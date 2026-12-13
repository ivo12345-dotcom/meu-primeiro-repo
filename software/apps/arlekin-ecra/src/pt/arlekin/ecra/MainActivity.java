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

/**
 * O ecrã do barco numa aplicação: uma WebView a abrir a página que o portátil do barco serve na rede do
 * barco. O que a aplicação dá a mais do que o browser: o ecrã do telemóvel nunca se apaga com ela à vista
 * (também em ecrã dividido, ao lado de outra aplicação), os apitos tocam sem ser preciso tocar na página
 * primeiro, e quando a rede falha ela tenta outra vez sozinha. O endereço do portátil guarda-se só no
 * telemóvel. Sem dependências externas, para o APK se construir só com o SDK (aapt2 + javac + d8).
 */
public class MainActivity extends Activity {
    private static final String FUNDO = "#0b1320";
    private static final String PREFS = "arlekin";
    private static final String CHAVE = "endereco";
    private static final String CAMINHO = "/arlequin-ecra/";
    private static final long TENTAR_MS = 5000;

    private final Handler mao = new Handler(Looper.getMainLooper());
    private final Runnable tentar = new Runnable() {
        @Override
        public void run() {
            abrir();
        }
    };
    private WebView web;
    private boolean semLigacao;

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
                if (pedido.isForMainFrame()) {
                    mostrarSemLigacao();
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView vista, RenderProcessGoneDetail detalhe) {
                recreate(); // a página rebentou: começa-se de novo em vez de fechar a aplicação
                return true;
            }
        });
        setContentView(web);
        if (endereco().isEmpty()) {
            pedirEndereco();
        } else {
            abrir();
        }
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

    private void abrir() {
        mao.removeCallbacks(tentar);
        semLigacao = false;
        web.loadUrl(url());
    }

    private static String esc(String t) {
        return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private void mostrarSemLigacao() {
        semLigacao = true;
        String pagina = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='background:" + FUNDO + ";color:#e8f0ff;font-family:sans-serif;padding:28px'>"
                + "<h2>Sem ligação ao barco</h2>"
                + "<p>Não consegui abrir <b>" + esc(url()) + "</b>.</p>"
                + "<p>O telemóvel está na rede Wi-Fi do barco? O portátil do barco está ligado?</p>"
                + "<p>Tento outra vez sozinha de 5 em 5 segundos.</p>"
                + "<p>Para mudar o endereço: tecla Voltar do telemóvel.</p></body></html>";
        web.loadDataWithBaseURL(null, pagina, "text/html", "utf-8", null);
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
                .setMessage("O que escreves no browser para abrir o ecrã do barco (os números e :3000).")
                .setView(caixa)
                .setPositiveButton("Guardar", (d, q) -> {
                    prefs().edit().putString(CHAVE, caixa.getText().toString().trim()).apply();
                    if (!endereco().isEmpty()) {
                        abrir();
                    }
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
        mao.removeCallbacks(tentar);
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
