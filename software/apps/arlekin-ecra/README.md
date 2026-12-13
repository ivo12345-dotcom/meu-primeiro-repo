# Arlekin — o ecrã do barco numa aplicação Android

Uma aplicação pequena que abre o ecrã do barco (a página que o portátil serve na rede do barco, em
`/arlequin-ecra/`). Feita a 13/12/2026, a pedido do dono, depois da viagem Oeiras → Figueira da Foz.

O que dá a mais do que abrir a página no browser:

- **o ecrã do telemóvel nunca se apaga** enquanto a aplicação estiver à vista;
- **funciona em ecrã dividido**, ao lado de outra aplicação (a carta, por exemplo), sem recarregar ao dividir ou rodar;
- **os apitos dos alarmes tocam** sem ser preciso tocar primeiro na página;
- **procura o portátil sozinha** na rede onde o telemóvel estiver (o endereço do portátil muda de rede para rede): primeiro o último endereço que deu, depois todos os vizinhos da rede Wi-Fi (ou do ponto de acesso do telemóvel), à porta 3000; nunca procura na rede móvel da operadora;
- **sem o portátil na rede, diz "Sem ligação ao barco"** e continua a procurar de 8 em 8 segundos;
- a tecla Voltar abre um menu: recarregar, mudar o endereço do barco, sair.

O endereço do portátil guarda-se só no telemóvel e não vai dentro do APK.

## Construir

Os mesmos requisitos da `vts-alges` (JDK 17, SDK com `platforms;android-34` e `build-tools;34.0.0`), sem Gradle:

```bash
bash software/apps/arlekin-ecra/build.sh
```

(`ENDERECO=<endereço>:3000` antes do comando deixa um endereço já escrito; não é preciso.)

## Por provar

A versão 1.0 (13/12/2026) abriu no telemóvel do dono com o ecrã azul vazio: ele estava fora da rede do
portátil e a aplicação ficava à espera sem dizer nada. A 1.1 procura o portátil e diz quando não o acha. A
procura foi provada no portátil (as mesmas funções, corridas em Java: achou o programa do barco em 3,6 s);
**num telemóvel a 1.1 ainda não correu**: falta ver a procura, o ecrã dividido, o ecrã sempre ligado e os apitos.
