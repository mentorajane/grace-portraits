import { useEffect, useRef, useState } from "react";
import { Send, Loader2, X, Download, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useImageContext } from "@/contexts/ImageContext";
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; text?: string; image?: string; error?: boolean };

const QUICK = [
  { label: "Formato", text: "Mude o formato da imagem para quadrado 1:1, mantendo a pessoa inteira" },
  { label: "Cabelo", text: "Mude o corte de cabelo para curto moderno, mantendo a cor natural" },
  { label: "Roupa", text: "Troque a roupa por um terno preto elegante" },
  { label: "Ambiente", text: "Troque o ambiente por uma praia ao pôr do sol" },
  { label: "Expressão", text: "Mude a expressão para um sorriso natural e confiante" },
  { label: "Posição", text: "Mude a pose para braços cruzados, corpo levemente de lado" },
];

interface Props { imageUrl: string; styleName: string; onClose: () => void }

const EditChat = ({ imageUrl, styleName, onClose }: Props) => {
  const { loadImages } = useImageContext();
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", text: "Olá! Diga o que você quer mudar nesta imagem: formato, cabelo, roupa, ambiente, expressão ou posição.", image: imageUrl },
  ]);
  const [current, setCurrent] = useState(imageUrl);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: t }]);
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("edit-persona", {
      body: { imageUrl: current, instruction: t, styleName },
    });
    setLoading(false);
    if (error || !data?.imageUrl) {
      let msg = data?.error || "Não consegui editar a imagem. Tente novamente.";
      try { const b = await (error as any)?.context?.json?.(); if (b?.error) msg = b.error; } catch { /* ignore */ }
      setMessages((m) => [...m, { role: "assistant", text: msg, error: true }]);
      return;
    }
    setCurrent(data.imageUrl);
    setMessages((m) => [...m, { role: "assistant", text: "Pronto! Quer ajustar mais alguma coisa?", image: data.imageUrl }]);
    if (data.image) loadImages();
  };

  const download = async (url: string) => {
    try {
      const blob = await (await fetch(url)).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `persona-editada.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch { toast.error("Erro ao baixar"); }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-background flex flex-col animate-fade-in">
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-persona-dark" />
          <div>
            <p className="font-medium text-persona-dark leading-tight">Editar imagem</p>
            <p className="text-xs text-persona-medium">{styleName}</p>
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Fechar chat" className="rounded-full">
          <X className="w-5 h-5" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-2xl mx-auto space-y-5">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={
                m.role === "user"
                  ? "bg-persona-dark text-white rounded-3xl rounded-br-md px-4 py-2.5 max-w-[85%]"
                  : `rounded-3xl rounded-bl-md px-4 py-3 max-w-[85%] ${m.error ? "bg-red-50 text-red-700" : "bg-persona-light text-persona-dark"}`
              }>
                {m.text && <p className="text-sm whitespace-pre-wrap">{m.text}</p>}
                {m.image && (
                  <div className="mt-2 relative">
                    <img src={m.image} alt="Imagem" className="rounded-2xl max-h-[45vh] w-auto object-contain" />
                    <Button size="icon" variant="ghost" onClick={() => download(m.image!)} title="Baixar" className="absolute top-2 right-2 bg-white/90 hover:bg-white rounded-full w-9 h-9">
                      <Download className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-persona-light rounded-3xl px-4 py-3 flex items-center gap-2 text-sm text-persona-medium">
                <Loader2 className="w-4 h-4 animate-spin" /> Editando imagem...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t px-4 pt-3 pb-4">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {QUICK.map((q) => (
              <button key={q.label} type="button" disabled={loading} onClick={() => setInput(q.text)}
                className="shrink-0 text-xs px-3 py-1.5 rounded-full border border-persona-subtle/50 text-persona-dark hover:bg-persona-light disabled:opacity-40">
                {q.label}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 bg-persona-light rounded-3xl p-2">
            <Textarea value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Descreva a edição..." rows={1}
              className="min-h-[40px] max-h-32 resize-none border-0 bg-transparent focus-visible:ring-0 shadow-none" />
            <Button type="submit" size="icon" disabled={loading || !input.trim()} className="rounded-full shrink-0" aria-label="Enviar">
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default EditChat;
