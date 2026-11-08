import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/useAuth';
import { useToast } from '@/hooks/use-toast';
import { lerDownloadPendente } from '@/lib/downloadPendente';
import { EVENTO_ENTREGUE } from './RetomarDownload';

/**
 * Pede o WhatsApp depois que a pessoa já entrou e já recebeu o material.
 *
 * O login por Google e por link no e-mail já entrega o e-mail. Aqui se pede só o
 * WhatsApp. Desde 08/11/2026 a janela NÃO tem saída: sem X, sem "Responder
 * depois", sem fechar clicando fora. A única forma de sair é salvar um número
 * válido. Empresa e área deixaram de ser perguntadas no mesmo dia; as colunas
 * continuam no banco com o que já foi respondido.
 */

// WhatsApp brasileiro com DDD: 10 dígitos (fixo) ou 11 (celular).
const soDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 11);

const formatarTelefone = (v: string) => {
  const d = soDigitos(v);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

const telefoneValido = (v: string) => {
  const n = soDigitos(v).length;
  return n === 10 || n === 11;
};

const CompletarPerfilModal = () => {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [tentouSalvar, setTentouSalvar] = useState(false);

  // Quem entrou para buscar um material recebe o material primeiro. Perguntar
  // antes disso é cobrar pedágio na porta, exatamente o que queremos evitar.
  const [materialNaFrente, setMaterialNaFrente] = useState(() => !!lerDownloadPendente());

  useEffect(() => {
    if (!materialNaFrente) return;
    const liberar = () => setMaterialNaFrente(false);
    window.addEventListener(EVENTO_ENTREGUE, liberar);
    return () => window.removeEventListener(EVENTO_ENTREGUE, liberar);
  }, [materialNaFrente]);

  useEffect(() => {
    if (authLoading || !user || materialNaFrente) return;

    let cancelado = false;

    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('whatsapp')
        .eq('id', user.id)
        .maybeSingle();

      if (cancelado || error || !data) return;
      if (data.whatsapp) return; // já respondeu

      setOpen(true);
    })();

    return () => {
      cancelado = true;
    };
  }, [user, authLoading, materialNaFrente]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setTentouSalvar(true);
    if (!telefoneValido(whatsapp)) return;

    setSalvando(true);
    const { error } = await supabase
      .from('profiles')
      .update({ whatsapp: soDigitos(whatsapp) })
      .eq('id', user.id);
    setSalvando(false);

    if (error) {
      toast({
        variant: 'destructive',
        title: 'Não consegui salvar',
        description: error.message,
      });
      return;
    }

    toast({ title: 'Pronto, seu WhatsApp foi salvo.' });
    setOpen(false);
  };

  if (!open) return null;

  const invalido = tentouSalvar && !telefoneValido(whatsapp);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(34, 45, 25, 0.7)' }}
    >
      <div className="bg-escutaris-offwhite w-full max-w-md rounded-sm shadow-2xl relative animate-fade-in">
        <form onSubmit={salvar} className="p-8">
          <p className="font-poppins text-xs tracking-widest uppercase text-escutaris-terracota mb-3">
            Falta pouco
          </p>
          <h2 className="font-cormorant text-3xl font-semibold text-escutaris-verde leading-tight mb-2">
            Qual é o seu WhatsApp?
          </h2>
          <p className="font-poppins text-sm text-muted-foreground mb-6 leading-relaxed">
            É por lá que chegam os materiais novos da Comunidade.
          </p>

          <div className="mb-6">
            <label className="font-poppins text-sm text-foreground/80 block mb-1.5" htmlFor="perfil-whatsapp">
              WhatsApp
            </label>
            <input
              id="perfil-whatsapp"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              autoFocus
              value={whatsapp}
              onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
              placeholder="(71) 98765-4321"
              aria-invalid={invalido}
              className={`w-full font-poppins text-sm border rounded-sm px-3 py-2.5 bg-white focus:outline-none focus:border-escutaris-terracota transition-colors ${
                invalido ? 'border-red-500' : 'border-escutaris-verde/20'
              }`}
            />
            {invalido ? (
              <p className="font-poppins text-xs text-red-600 mt-1.5">
                Digite o número com DDD, só os números.
              </p>
            ) : (
              <p className="font-poppins text-xs text-muted-foreground mt-1.5 leading-relaxed">
                A Escutaris usa seu número só para enviar conteúdos e novidades. Para sair da lista, basta pedir.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={salvando}
            className="w-full bg-escutaris-terracota text-white font-poppins font-medium py-3 rounded-sm hover:bg-escutaris-terracota/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </button>
        </form>
      </div>
    </div>
  );
};

export default CompletarPerfilModal;
