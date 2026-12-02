package pt.carteira

import android.Manifest
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.viewmodel.compose.viewModel
import pt.carteira.data.ModoEcra
import pt.carteira.lembretes.Lembretes
import pt.carteira.ui.MainViewModel
import pt.carteira.ui.Navegacao
import pt.carteira.ui.theme.CarteiraTema

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            val vm: MainViewModel = viewModel()
            val aparencia by vm.aparencia.collectAsState()
            val escuro = when (aparencia.modo) {
                ModoEcra.SISTEMA -> isSystemInDarkTheme()
                ModoEcra.CLARO -> false
                ModoEcra.ESCURO -> true
            }

            // ícones da barra de estado legíveis no modo escolhido na app
            DisposableEffect(escuro) {
                val estilo = if (escuro) SystemBarStyle.dark(Color.TRANSPARENT)
                else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                enableEdgeToEdge(statusBarStyle = estilo, navigationBarStyle = estilo)
                onDispose { }
            }

            CarteiraTema(paleta = aparencia.paleta, modo = aparencia.modo) {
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
