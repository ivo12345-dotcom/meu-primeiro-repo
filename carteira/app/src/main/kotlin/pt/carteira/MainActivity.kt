package pt.carteira

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import pt.carteira.lembretes.Lembretes
import pt.carteira.ui.MainViewModel
import pt.carteira.ui.Navegacao
import pt.carteira.ui.theme.CarteiraTema

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            CarteiraTema {
                val vm: MainViewModel = viewModel()

                // Android 13+: pedir autorização para os lembretes diários
                val pedirPermissao = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
                LaunchedEffect(Unit) {
                    if (Build.VERSION.SDK_INT >= 33 && !Lembretes.temPermissao(this@MainActivity)) {
                        pedirPermissao.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }

                Navegacao(vm)
            }
        }
    }
}
