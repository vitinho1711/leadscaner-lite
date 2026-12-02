import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BRAZILIAN_STATES, PIPELINE_STAGES } from '../../lib/constants';
import type { LeadSource, LeadStatus } from '../../types';

interface CreateLeadModalProps {
  open: boolean;
  onClose: () => void;
  defaultSource?: LeadSource;
}

export const CreateLeadModal: React.FC<CreateLeadModalProps> = ({
  open,
  onClose,
  defaultSource = 'manual',
}) => {
  const { importLeads, showToast } = useApp();
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [website, setWebsite] = useState('');
  const [niche, setNiche] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('SP');
  const [source, setSource] = useState<LeadSource>(defaultSource);
  const [status, setStatus] = useState<LeadStatus>('novo_lead');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSubmitting(true);
    try {
      const res = await importLeads([
        {
          company_name: companyName,
          contact_name: contactName || null,
          phone: phone || null,
          instagram_username: instagram || null,
          website: website || null,
          niche: niche || null,
          city: city || null,
          state: stateUf || null,
          source,
          status,
          notes: notes || null,
        },
      ]);

      if (res.skippedDuplicates > 0 && res.inserted.length === 0) {
        showToast(
          'Lead duplicado detectado (mesmo telefone ou Instagram já cadastrado no CRM).',
          'error'
        );
      } else {
        showToast('Lead adicionado ao CRM.', 'success');
        setCompanyName('');
        setContactName('');
        setPhone('');
        setInstagram('');
        setWebsite('');
        setNiche('');
        setCity('');
        setNotes('');
        onClose();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao cadastrar lead.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-xl border border-[#262A30] bg-[#14161A] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#262A30] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F5]">Novo lead manual</h2>
            <p className="text-xs text-[#9299A3]">
              Deduplicação automática por telefone e Instagram.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9299A3] hover:text-[#F5F5F5] hover:bg-[#090A0C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#9299A3] mb-1">Nome da empresa *</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Imobiliária Prime"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Responsável</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nome do contato"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Telefone / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Instagram</label>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@usuario ou URL"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Site (opcional)</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="Vazio se não possui site"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Nicho</label>
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Ex: Clínicas odontológicas"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs text-[#9299A3] mb-1">Cidade</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="São Paulo"
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9299A3] mb-1">UF</label>
                <select
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value)}
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-2 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
                >
                  {BRAZILIAN_STATES.map((s) => (
                    <option key={s.uf} value={s.uf}>
                      {s.uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Origem</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
              >
                <option value="manual">Cadastro manual</option>
                <option value="google_maps">Google Maps</option>
                <option value="instagram">Instagram</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9299A3] mb-1">Etapa inicial</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatus)}
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#C5A46D] focus:outline-none"
              >
                {PIPELINE_STAGES.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#9299A3] mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Informações relevantes sobre o negócio..."
              className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#262A30]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#262A30] px-4 py-2 text-xs font-medium text-[#9299A3] hover:text-[#F5F5F5]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#090A0C] hover:bg-[#D4B57E] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting ? 'Salvando...' : 'Adicionar lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
