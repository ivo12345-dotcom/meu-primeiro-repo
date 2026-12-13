package pt.arlekin.ecra;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * O ecrã do barco numa aplicação: uma WebView a abrir a página que o portátil do barco serve na rede do
 * barco. O que a aplicação dá a mais do que o browser: o ecrã do telemóvel nunca se apaga com ela à vista
 * (também em ecrã dividido, ao lado de outra aplicação), os apitos tocam sem ser preciso tocar na página
 * primeiro, e quando a rede falha ela tenta outra vez sozinha. O portátil é procurado pela aplicação na rede
 * onde o telemóvel estiver (o endereço dele muda de rede para rede): primeiro o último endereço que deu, depois
 * todos os vizinhos da rede, à porta 3000. O endereço guarda-se só no telemóvel. Sem dependências externas, para o APK se construir só com o SDK (aapt2 + javac + d8).
 */
public class MainActivity extends Activity {
    private static final String FUNDO = "#0b1320";
    private static final String PREFS = "arlekin";
    private static final String CHAVE = "endereco";
    private static final String CAMINHO = "/arlequin-ecra/";
    private static final long TENTAR_MS = 8000;
    private static final int PORTA = 3000;
    private static final int LIGAR_MS = 700;
    private static final int LER_MS = 2500;

    private final Handler mao = new Handler(Looper.getMainLooper());
    private final Runnable tentar = new Runnable() {
        @Override
        public void run() {
            abrir();
        }
    };
    private WebView web;
    private boolean semLigacao;
    private boolean aProcurar;
    private boolean aberto;
    private boolean fechada;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        // o ecrã do telemóvel não se apaga enquanto a aplicação estiver à vista
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor(FUNDO));
        getWindow().setNavigationBarColor(Color.parseColor(FUNDO));
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // os apitos dos alarmes tocam sem um toque primeiro
        s.setTextZoom(100);
        web.setBackgroundColor(Color.parseColor(FUNDO));
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest pedido) {
                Uri uri = pedido.getUrl();
                Uri barco = Uri.parse(url());
                if (uri.getHost() != null && uri.getHost().equals(barco.getHost())) {
                    return false; // o próprio ecrã do barco
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri)); // o resto abre no browser
                } catch (Exception e) {
                    // sem aplicação para abrir a ligação: fica como está
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView vista, WebResourceRequest pedido, WebResourceError erro) {
                if (pedido.isForMainFrame() && aberto) {
                    aberto = false;
                    abrir(); // o portátil mudou de endereço ou saiu da rede: procura-se outra vez
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView vista, RenderProcessGoneDetail detalhe) {
                recreate(); // a página rebentou: começa-se de novo em vez de fechar a aplicação
                return true;
            }
        });
        setContentView(web);
        abrir();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private String endereco() {
        return prefs().getString(CHAVE, getString(R.string.endereco_inicial)).trim();
    }

    /** O endereço escrito pelo dono, feito URL: sem http:// leva-o; sem caminho leva o do ecrã do barco. */
    private String url() {
        String e = endereco();
        if (!e.startsWith("http://") && !e.startsWith("https://")) {
            e = "http://" + e;
        }
        Uri u = Uri.parse(e);
        String caminho = u.getPath();
        if (caminho == null || caminho.isEmpty() || "/".equals(caminho)) {
            while (e.endsWith("/")) {
                e = e.substring(0, e.length() - 1);
            }
            e = e + CAMINHO;
        }
        return e;
    }

    /** Procura o portátil (fora da linha principal) e abre o ecrã do barco; sem ele, diz porquê e tenta de novo. */
    private void abrir() {
        mao.removeCallbacks(tentar);
        if (aProcurar || fechada) {
            return;
        }
        aProcurar = true;
        if (!semLigacao) {
            mostrar("A procurar o barco…", "<p>À procura do portátil do barco na rede Wi-Fi do telemóvel.</p>");
        }
        final String guardado = endereco();
        final String urlGuardado = guardado.isEmpty() ? null : url();
        new Thread(() -> {
            String achado;
            if (urlGuardado != null && responde(urlGuardado)) {
                achado = guardado;
            } else {
                achado = procurarNaRede();
            }
            final String fim = achado;
            mao.post(() -> {
                aProcurar = false;
                if (fechada) {
                    return;
                }
                if (fim == null) {
                    mostrarSemLigacao();
                    return;
                }
                if (!fim.equals(guardado)) {
                    prefs().edit().putString(CHAVE, fim).apply();
                }
                semLigacao = false;
                aberto = true;
                web.loadUrl(url());
            });
        }).start();
    }

    /** Há um servidor do barco (SignalK) neste endereço? */
    private static boolean responde(String ecra) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(ecra);
            c = (HttpURLConnection) new URL(u.getProtocol(), u.getHost(), u.getPort() < 0 ? u.getDefaultPort() : u.getPort(), "/signalk").openConnection();
            c.setConnectTimeout(LER_MS);
            c.setReadTimeout(LER_MS);
            if (c.getResponseCode() != 200) {
                return false;
            }
            try (InputStream in = c.getInputStream()) {
                byte[] b = new byte[2048];
                int n = in.read(b);
                return n > 0 && new String(b, 0, n, "UTF-8").contains("signalk");
            }
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) {
                c.disconnect();
            }
        }
    }

    /** As redes locais do telemóvel (o Wi-Fi a que está ligado e, se for ele o ponto de acesso, a rede que dá). */
    private static List<byte[]> redes() {
        List<byte[]> r = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                // só as redes locais (Wi-Fi, ponto de acesso, cabo): nunca a rede móvel da operadora
                if (!ni.isUp() || ni.isLoopback() || !ni.getName().matches("(?i)(wlan|swlan|ap|softap|wifi|eth|usb|rndis|bt-pan|p2p).*")) {
                    continue;
                }
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        r.add(a.getAddress());
                    }
                }
            }
        } catch (Exception e) {
            // sem lista de redes: fica vazia e a aplicação diz que não achou o barco
        }
        return r;
    }

    /** Bate à porta 3000 de todos os vizinhos de cada rede; devolve "a.b.c.d:3000" do primeiro que for o barco. */
    private static String procurarNaRede() {
        final AtomicReference<String> achado = new AtomicReference<>(null);
        ExecutorService varios = Executors.newFixedThreadPool(48);
        for (final byte[] eu : redes()) {
            for (int i = 1; i < 255; i++) {
                if (i == (eu[3] & 0xff)) {
                    continue;
                }
                final String ip = (eu[0] & 0xff) + "." + (eu[1] & 0xff) + "." + (eu[2] & 0xff) + "." + i;
                varios.execute(() -> {
                    if (achado.get() != null) {
                        return;
                    }
                    try (Socket s = new Socket()) {
                        s.connect(new InetSocketAddress(ip, PORTA), LIGAR_MS);
                    } catch (Exception e) {
                        return;
                    }
                    if (responde("http://" + ip + ":" + PORTA + "/")) {
                        achado.compareAndSet(null, ip + ":" + PORTA);
                    }
                });
            }
        }
        varios.shutdown();
        try {
            varios.awaitTermination(20, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        varios.shutdownNow();
        return achado.get();
    }

    private void mostrar(String titulo, String corpo) {
        String pagina = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='background:" + FUNDO + ";color:#e8f0ff;font-family:sans-serif;padding:28px'>"
                + "<h2>" + titulo + "</h2>" + corpo + "</body></html>";
        web.loadDataWithBaseURL(null, pagina, "text/html", "utf-8", null);
    }

    private static String esc(String t) {
        return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private void mostrarSemLigacao() {
        semLigacao = true;
        aberto = false;
        mostrar("Sem ligação ao barco", "<p>Não encontrei o portátil do barco nesta rede.</p>"
                + "<p>A aplicação só funciona com o telemóvel <b>na mesma rede Wi-Fi do portátil</b> "
                + "(ou com o portátil ligado ao ponto de acesso do telemóvel), e com o programa do barco a correr.</p>"
                + (endereco().isEmpty() ? "" : "<p>Último endereço que deu: " + esc(endereco()) + "</p>")
                + "<p>Continuo a procurar sozinha.</p>"
                + "<p>Para escrever o endereço à mão: tecla Voltar do telemóvel.</p>");
        mao.removeCallbacks(tentar);
        mao.postDelayed(tentar, TENTAR_MS);
    }

    private void pedirEndereco() {
        mao.removeCallbacks(tentar);
        final EditText caixa = new EditText(this);
        caixa.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        caixa.setHint("192.168.1.20:3000");
        caixa.setText(endereco());
        new AlertDialog.Builder(this)
                .setTitle("Endereço do portátil do barco")
                .setMessage("Só é preciso se a aplicação não o encontrar sozinha: o que escreves no browser para abrir o ecrã do barco (os números e :3000).")
                .setView(caixa)
                .setPositiveButton("Guardar", (d, q) -> {
                    prefs().edit().putString(CHAVE, caixa.getText().toString().trim()).apply();
                    aberto = false;
                    semLigacao = false;
                    abrir();
                })
                .setNegativeButton("Cancelar", (d, q) -> {
                    if (semLigacao) {
                        mao.postDelayed(tentar, TENTAR_MS);
                    }
                })
                .show();
    }

    /** A tecla Voltar abre o menu da aplicação (a navegação do ecrã do barco é toda pelos botões dele). */
    @Override
    public void onBackPressed() {
        String[] opcoes = { "Recarregar o ecrã", "Mudar o endereço do barco", "Sair" };
        new AlertDialog.Builder(this)
                .setTitle("Arlekin")
                .setItems(opcoes, (d, qual) -> {
                    if (qual == 0) {
                        aberto = false;
                        semLigacao = false;
                        abrir();
                    } else if (qual == 1) {
                        pedirEndereco();
                    } else {
                        finish();
                    }
                })
                .show();
    }

    @Override
    protected void onDestroy() {
        fechada = true;
        mao.removeCallbacks(tentar);
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
