export interface InstagramLookupResult {
  company_name: string;
  instagram_username: string;
  instagram_url: string;
  instagram_bio: string | null;
  website: string | null;
  phone: string | null;
  followers_count: number | null;
  media_count: number | null;
}

function extractPhoneFromBio(bio?: string | null): string | null {
  if (!bio) return null;
  const match = bio.match(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\d{4}|\d{4})[-.\s]?\d{4}/);
  return match ? match[0].trim() : null;
}

export function normalizeInstagramHandle(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1].replace(/\/$/, '').toLowerCase();
  }
  return trimmed.replace(/^@+/, '').replace(/\/$/, '').toLowerCase();
}

export async function lookupInstagramBusinessProfile(
  rawUsername: string,
  accessToken: string,
  businessAccountId: string
): Promise<InstagramLookupResult> {
  const username = normalizeInstagramHandle(rawUsername);
  if (!username || !/^[a-z0-9._]{1,30}$/.test(username)) {
    throw new Error('Nome de usuário do Instagram inválido.');
  }

  const fields = `business_discovery.username(${username}){id,username,name,biography,website,followers_count,media_count}`;
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(
    businessAccountId
  )}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`;

  const response = await fetch(url);
  const data = (await response.json()) as {
    business_discovery?: {
      username?: string;
      name?: string;
      biography?: string;
      website?: string;
      followers_count?: number;
      media_count?: number;
    };
    error?: { message?: string; code?: number };
  };

  if (!response.ok || data.error) {
    throw new Error(
      data.error?.message ||
        'Não foi possível consultar o perfil via Instagram Graph API (verifique se é uma conta Comercial/Criador pública e se o token está válido).'
    );
  }

  const profile = data.business_discovery;
  if (!profile) {
    throw new Error(`Perfil @${username} não encontrado na Business Discovery API.`);
  }

  const cleanUsername = (profile.username || username).toLowerCase();
  const bio = profile.biography?.trim() || null;

  return {
    company_name: profile.name?.trim() || `@${cleanUsername}`,
    instagram_username: cleanUsername,
    instagram_url: `https://www.instagram.com/${cleanUsername}/`,
    instagram_bio: bio,
    website: profile.website?.trim() || null,
    phone: extractPhoneFromBio(bio),
    followers_count: typeof profile.followers_count === 'number' ? profile.followers_count : null,
    media_count: typeof profile.media_count === 'number' ? profile.media_count : null,
  };
}
