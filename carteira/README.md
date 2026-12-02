# Carteira Imobiliária 🏠

App Android para gerir a tua carteira de clientes do imobiliário: contactos, o que cada
cliente procura, imóveis angariados, histórico de conversas e lembretes. Tudo offline,
tudo no telemóvel.

## Instalar no telemóvel

1. No telemóvel, abre:
   **https://github.com/ivo12345-dotcom/meu-primeiro-repo/releases/download/carteira-latest/Carteira.apk**
2. Abre o ficheiro descarregado. Se o Android pedir, autoriza *"Instalar apps desconhecidas"* para o browser.
3. Pronto. As versões novas instalam por cima **sem perder os dados**.

> Também está em *Actions → Carteira — build do APK → carteira-apk* (precisa de sessão no GitHub).

## O que faz

| Área | Funcionalidades |
|---|---|
| **Painel** | Clientes ativos, negócios em negociação, imóveis ativos, contactos em atraso; funil por estado (toque para filtrar); agenda dos próximos 7 dias com botão de ligar; atividade recente |
| **Clientes A–Z** | Lista alfabética com cabeçalhos por letra e índice lateral; pesquisa sem acentos por nome, telefone, zona, notas, NIF; filtros por estado, tipo e favoritos |
| **Ficha do cliente** | Ligar, SMS, WhatsApp, e-mail e mapa num toque; estado do negócio; próximo contacto (amanhã / 1 semana / 1 mês / data); contactos com validação de NIF; o que procura (tipo, tipologia, zonas, orçamento, crédito); descrição; **imóveis compatíveis** com pontuação; histórico de chamadas, visitas, reuniões e propostas; partilhar ficha |
| **Novo cliente** | Importar do telemóvel (sem pedir permissões), aviso de telefone duplicado, validação de e-mail e NIF, orçamento em linguagem natural ("250k", "1,5M", "250.000") |
| **Imóveis** | Angariações com referência, tipo, negócio, estado, tipologia, preço, áreas, certificado energético, proprietário; **clientes interessados** com pontuação e botão de WhatsApp com mensagem pronta; partilhar ficha do imóvel |
| **Personalizar** | O nome dela no cumprimento do painel ("Bom dia, Ana"); 5 cores (Rosé por defeito, Lavanda, Verde sálvia, Azul petróleo, Terracota); modo claro, escuro ou automático |
| **Mais** | Cópia de segurança (JSON) e restauro; exportar clientes e imóveis para Excel (CSV); lembrete diário às 9h com os clientes a contactar |

### Como funciona o "compatível"

Cada cliente que procura casa é cruzado com cada imóvel ativo (0–100%):
negócio certo (compra/arrendamento) e tipo de imóvel são obrigatórios; depois contam o
orçamento (aceita até 10% acima, com aviso), a tipologia (igual ou maior) e as zonas
pretendidas (sem ligar a acentos). Só aparecem os que passam dos 50%.

## Estrutura do código

```
carteira/
├── core/      Kotlin puro, com testes: pesquisa, telefones, NIF, euros, CSV, agenda, cruzamento
└── app/       Android (Jetpack Compose + Material 3 + Room + WorkManager)
    ├── data/       Entidades (Cliente, Imovel, Interacao), DAOs, base de dados, repositório
    ├── lembretes/  Notificação diária
    └── ui/         Painel, Clientes, Ficha, Formulários, Imóveis, Mais
```

- Testes do núcleo: `./gradlew :core:test` (ou sem SDK Android: `gradle -PcoreOnly=true :core:test`)
- APK: `./gradlew :app:assembleDebug` — o GitHub Actions faz isto a cada push.

### Nota sobre a chave de assinatura

`debug.keystore` está no repositório de propósito: assim cada APK gerado pelo GitHub é
assinado com a mesma chave e as atualizações instalam por cima. É uma chave de depuração
(não serve para a Play Store). Como o repositório é público, alguém poderia assinar uma app
com ela — por isso instala a Carteira **só a partir do link acima**.

## Privacidade (RGPD)

Os dados ficam apenas no telemóvel (e na cópia automática do Android, se estiver ativa).
Não há servidores nem contas. Guarda só o necessário e apaga os clientes que o pedirem.
