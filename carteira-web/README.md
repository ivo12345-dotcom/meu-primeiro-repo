# Carteira Imobiliária — versão iPhone

Web app instalável (PWA) para iPhone. Abre-se no Safari e fica no ecrã principal com ícone
próprio. Funciona sem internet e os dados ficam guardados **só no iPhone**.

Tem as mesmas funcionalidades da versão Android, e as cópias de segurança servem para as duas.
Também tem coisas próprias do iPhone: guardar o cliente nos Contactos, pôr alertas no Calendário,
o número vermelho no ícone com os contactos do dia e mapas no Apple Maps.

## Instalar no iPhone
1. Abrir o link da app no **Safari**.
2. Tocar em **Partilhar** (quadrado com seta) → **Adicionar ao ecrã principal** → **Adicionar**.

## Código
Sem passo de compilação: HTML + CSS + módulos JavaScript (Preact + htm em `vendor/`).
- `core.js`: pesquisa, telefones, NIF, euros, CSV, agenda e cruzamento. Testes: `node --test core.test.mjs`
- `loja.js`: dados em IndexedDB
- `ecra-*.js`: ecrãs; `sw.js`: funcionamento sem internet
