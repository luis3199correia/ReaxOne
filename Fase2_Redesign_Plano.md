# Redesign ReaxOne — Plano da Fase 2

Estado em 15/12/2026. A Fase 1 está no `main` (barra de anúncio, transferência e NIF visíveis, Pack Turma e Pack Equipa, hero novo, "Pedir orçamento"). O ponto estável anterior ficou no branch `release/1.0.0`.

Ordem combinada: **1) Escolas & Professores → 2) Clubes & Treinadores → 3) versão ES**. Todas as páginas novas levam também versão EN.

---

## 1. Página Escolas & Professores

Estrutura (da proposta v2):

- Benefícios da bola de reação em Educação Física
- Plano de aula: sessão de 45 min, 24 alunos, 12 bolas
- Sugestões por ciclo de ensino (1.º ciclo, 2.º/3.º ciclo, secundário)
- Pack Turma e escalões de preço
- Como compram as escolas: pack ou orçamento → pró-forma → transferência → entrega
- Linha: "Em encomendas a partir de 50 bolas, entregamos em mão e damos uma aula de demonstração à turma."
- FAQ
- Pedido de orçamento já com "Escola" escolhido (`?tipo=escola`)

Quando a página existir, o botão "Sou professor / escola" do hero passa a levar a esta página (hoje leva ao Pack Turma).

## 2. Página Clubes & Treinadores

Mesmo modelo da página Escolas:

- Uso por modalidade: padel, ténis, futebol, formação
- Sessão de equipa
- Pack Equipa, Clube/Agrupamento (50+) e **meias de equipa**
- Pedido de orçamento já com "Clube" escolhido (`?tipo=clube`)

O botão "Sou treinador / clube" do hero passa a levar a esta página (hoje leva ao Pack Equipa).

## 3. Versão ES (reaxone.com/es)

Começar por: **Clubes & Treinadores, Loja, Packs e Pedir orçamento**.

Trabalho técnico:

- Novo idioma `es`: configuração i18n, URLs em espanhol, `es.json` e os redirecionamentos do middleware, que hoje estão fixos em `(pt|en)`
- Produtos com nome, descrição, cor e URL em ES, e guia ES nos packs (novos campos na base de dados)
- Com a loja em ES, carrinho, checkout e emails também têm de estar em ES: confirmação de encomenda, orçamento, ebooks e guias
- Termos, privacidade e envios em ES; hreflang e sitemap
- Envios: Espanha continental pela Batch e Canárias bloqueadas no site **já funcionam**. Canárias só por orçamento.
- Bizum: depende da resposta do IfthenPay

---

## O que falta do teu lado

1. **Preços das meias de equipa**, para a página Clubes
2. **Testemunhos:** texto e autorização do **Paulino Silva** (sem nome nem logótipo da escola em lado nenhum) e do **Diogo Palminha**; foto de cada, se quiseres. A faixa "Quem já usa" continua escondida até haver pelo menos 3 escolas ou clubes reais.
3. **Fotos de aulas e treinos de equipa**: só com autorização dos pais, ou sem caras reconhecíveis
4. **Espanhol:** quem revê as traduções (idealmente nativo) e nomes dos produtos em ES
5. **IfthenPay:** resposta sobre o Bizum
6. **Contabilidade:** confirmar o IVA nas vendas a Espanha (regras de vendas à distância/OSS na UE) e se a FacturaLusa trata bem faturas para clubes espanhóis com CIF

## Pendentes da Fase 1

- Confirmar autorização dos pais para `images/lifestyle/treino-reacao-criancas.jpg` (grelha da comunidade na home), ou retirar a foto
- Confirmar que Multibanco e cartão estão ativos no IfthenPay; o rodapé lista-os sempre
- O hero tem 1672 px de largura; se houver um original maior, trocar
- Se a avaliação Google aparecer em todos os produtos, deixar claro que é da loja (ex.: "avaliações da ReaxOne no Google") e nunca a pôr no `aggregateRating` do produto

## Fase 3 (depois)

- Escalões automáticos no carrinho, somando todas as cores:
  - 1 a 19 bolas: 9,90 €
  - 20 a 49 bolas: 9,15 €, com "poupas X €"
  - 50 ou mais: sob orçamento
- Variantes de cor: um só produto "Bola" com as cores como opções
- Até lá mantém-se a oferta automática por quantidade

## Regras a manter

- Prazos: "pró-forma até 48 h" e "entrega em 2–4 dias úteis". Só usar "24 h" ou "1–2 dias úteis" se estiverem garantidos o ano todo.
- As pró-formas são feitas à mão na FacturaLusa.
- Entrega em mão com aula de demonstração: não é opção do carrinho, é tratada caso a caso.
- Preços dos packs: Pack Turma 109,80 € (12 bolas, 9,15 €/bola); Pack Equipa 183 € (20 bolas, poupas 15 €); Clube/Agrupamento (50+) sob orçamento.
