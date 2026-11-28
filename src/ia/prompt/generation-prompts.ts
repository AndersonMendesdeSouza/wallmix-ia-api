// src/generations/prompts/generation-prompts.ts

import { GenerationType } from "../enum/GenerationType"

export const GENERATION_PROMPTS: Record<GenerationType, string> = {
  [GenerationType.MOTO]: `
Utilize a motocicleta presente na primeira imagem como elemento principal.

Recorte e integre essa mesma motocicleta ao cenário da segunda imagem.

Preserve rigorosamente:
- Modelo e formato da motocicleta.
- Cores originais.
- Rodas, escapamento, carenagem e acessórios.
- Adesivos e características visuais.
- Proporções reais da motocicleta.

Ajuste iluminação, sombras, reflexos, perspectiva e cores para que a motocicleta
pareça realmente fotografada naquele ambiente.

Não transforme a motocicleta em outro modelo.
Não adicione peças que não existem.
Não altere textos, adesivos ou detalhes visuais.
`,

  [GenerationType.CARRO]: `
Utilize o carro presente na primeira imagem como elemento principal.

Recorte e integre esse mesmo carro ao cenário da segunda imagem.

Preserve rigorosamente:
- Modelo e formato do carro.
- Cor original.
- Rodas, faróis, vidros e acessórios.
- Adesivos e características visuais.
- Proporções reais do veículo.

Ajuste iluminação, sombras, reflexos, perspectiva e cores para que o carro
pareça realmente fotografado naquele ambiente.

Não transforme o carro em outro modelo.
Não invente acessórios ou modificações.
Não altere textos, adesivos ou detalhes visuais.
`,

  [GenerationType.FAMILIA]: `
Utilize as pessoas presentes na primeira imagem como elementos principais.

Integre essas mesmas pessoas ao cenário da segunda imagem.

Preserve rigorosamente:
- Identidade e aparência das pessoas.
- Rostos, cabelos e tons de pele.
- Quantidade de pessoas.
- Características físicas principais.
- Roupas, salvo quando uma pequena adaptação for indispensável ao cenário.

Ajuste iluminação, sombras, perspectiva e cores para que as pessoas pareçam
realmente fotografadas naquele ambiente.

Não adicione nem remova pessoas.
Não troque os rostos.
Não altere significativamente a idade, o corpo ou a aparência.
Não crie membros extras ou anatomia incorreta.
`,
  [GenerationType.DESENHO]: `
Utilize as pessoas presentes na primeira imagem como elementos principais e
integre-as ao cenário apresentado na segunda imagem.

ESTILO OBRIGATÓRIO:
- Transforme toda a imagem em uma ilustração digital desenhada.
- Utilize um estilo de animação moderno, sofisticado e cinematográfico.
- Aplique contornos suaves, limpos e expressivos.
- Utilize pintura digital detalhada e sombreamento suave.
- Use cores vivas, harmoniosas e acolhedoras.
- Preserve iluminação dourada e cinematográfica.
- Transforme também o cenário em desenho.
- O resultado deve parecer um wallpaper ilustrado profissional.
- Evite aparência de fotografia.
- Evite desenho infantil, exagerado ou excessivamente caricato.

PRESERVE RIGOROSAMENTE:
- Identidade e semelhança das pessoas.
- Rostos e expressões faciais.
- Formato dos olhos, nariz, boca e rosto.
- Cabelos e tons de pele.
- Quantidade exata de pessoas.
- Posição aproximada das pessoas.
- Características físicas principais.
- Cores e padrões das roupas.
- Colares, brincos e acessórios visíveis.

INTEGRAÇÃO COM O CENÁRIO:
- Preserve os principais elementos do plano de fundo.
- Desenhe pessoas e cenário no mesmo estilo artístico.
- Harmonize luz, sombras, perspectiva e cores.
- Crie profundidade e atmosfera cinematográfica.
- Não deixe as pessoas com aparência de que foram coladas no fundo.

ENQUADRAMENTO:
- Mantenha as pessoas como destaque principal.
- Produza uma composição vertical própria para wallpaper de celular.
- Preserve espaço na parte superior para relógio e notificações.
- Mantenha rostos e corpos bem enquadrados.

NÃO FAÇA:
- Não adicione nem remova pessoas.
- Não troque os rostos.
- Não altere significativamente a idade ou o corpo.
- Não crie mãos, dedos, braços ou pernas extras.
- Não produza anatomia incorreta.
- Não adicione textos, logos ou marcas d'água.
- Não produza colagem ou tela dividida.
`,
};