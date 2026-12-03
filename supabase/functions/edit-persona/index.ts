import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

const AI_MODEL = 'google/gemini-3-pro-image';

const IDENTITY = `You are editing an existing photo. ABSOLUTE IDENTITY LOCK: keep the exact same person — identical face, facial features, skin tone, eye shape, nose, lips, body type and proportions. Change ONLY what the user requests below. Keep everything else unchanged. Photorealistic result.`;

const Body = z.object({
  imageUrl: z.string().min(10).max(15_000_000),
  instruction: z.string().min(1).max(2000),
  styleName: z.string().min(1).max(200),
});

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { imageUrl, instruction, styleName } = parsed.data;

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    if (!imageUrl.startsWith('data:image/') && !imageUrl.startsWith(`${supabaseUrl}/storage/`)) {
      return json({ error: 'Imagem inválida' }, 400);
    }

    const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'user', content: [
          { type: 'text', text: `${IDENTITY}\n\nREQUESTED EDIT: ${instruction}` },
          { type: 'image_url', image_url: { url: imageUrl } },
        ] }],
        modalities: ['image', 'text'],
      }),
    });
    if (res.status === 402) return json({ error: 'Créditos de IA esgotados. Adicione créditos ao workspace.' }, 402);
    if (res.status === 429) return json({ error: 'Muitas solicitações. Aguarde um pouco e tente novamente.' }, 429);
    if (!res.ok) { console.error(res.status, await res.text()); return json({ error: 'Falha ao editar a imagem' }, 500); }

    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    const out: string | undefined = msg?.images?.[0]?.image_url?.url;
    if (!out) return json({ error: 'A IA não retornou imagem', text: msg?.content ?? null }, 422);

    const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const bytes = Uint8Array.from(atob(out.split(',')[1]), (c) => c.charCodeAt(0));
    const fileName = `${crypto.randomUUID()}-edit.png`;
    const { error: upErr } = await supabase.storage.from('persona-images').upload(fileName, bytes, { contentType: 'image/png' });
    if (upErr) { console.error(upErr); return json({ imageUrl: out, text: msg?.content ?? null }); }
    const { data: { publicUrl } } = supabase.storage.from('persona-images').getPublicUrl(fileName);
    const row = { original_image_url: imageUrl.startsWith('data:') ? 'temporary-session-image' : imageUrl, style_name: `${styleName} (editada)`, generated_image_url: publicUrl, is_favorite: false };
    const { data: saved } = await supabase.from('generated_images').insert(row).select().single();
    return json({ imageUrl: publicUrl, image: saved ?? null, text: msg?.content ?? null });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro inesperado ao editar' }, 500);
  }
});
