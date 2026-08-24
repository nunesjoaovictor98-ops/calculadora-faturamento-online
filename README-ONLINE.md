# Calculadora de Faturamento — versão online sincronizada

## Arquitetura
- Next.js / React
- Supabase Auth (e-mail + senha)
- Supabase Postgres + RLS
- Vercel para hospedagem

## 1. Criar a tabela no Supabase
Abra **SQL Editor** no projeto Supabase, cole o conteúdo de `supabase-setup.sql` e clique em **Run**.

## 2. Criar usuários
No Supabase, abra **Authentication > Users > Add user**. Crie uma conta para cada pessoa usando e-mail e senha.

## 3. Variáveis de ambiente
Na Vercel, configure:
- `NEXT_PUBLIC_SUPABASE_URL=https://njuxmvzhlvucjzcmotry.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_8HfGNVNenOyKlF-JVL6YFw_YtDt085r`

## 4. Publicar
Importe este projeto na Vercel ou execute `vercel --prod` na raiz do projeto.

## Como o usuário acessa
Após a publicação, a Vercel fornecerá uma URL `https://...vercel.app`.
Ao abrir o link, aparece a tela de login. Cada usuário acessa com seu e-mail e senha cadastrados no Supabase.

## Sincronização
O estado do aplicativo é salvo em `public.app_state`, uma linha por `auth.users.id`. As políticas RLS impedem um usuário de ler ou alterar os dados de outro usuário.

## Atualização CMV e margens líquidas
Esta versão adiciona CMV (%) por mês, CMV projetado em R$, margem bruta após CMV, percentual das despesas sobre faturamento e margem líquida final após CMV + impostos + despesas. Meses antigos sem CMV são tratados como 0% até serem preenchidos.
