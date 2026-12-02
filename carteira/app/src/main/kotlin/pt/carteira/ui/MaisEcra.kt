package pt.carteira.ui

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Restore
import androidx.compose.material.icons.filled.TableChart
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.text.KeyboardOptions
import pt.carteira.data.ModoEcra
import pt.carteira.data.Paleta
import pt.carteira.lembretes.Lembretes
import pt.carteira.ui.theme.corDaPaleta
import java.time.LocalDate

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MaisEcra(vm: MainViewModel) {
    val contexto = LocalContext.current
    val clientes by vm.clientes.collectAsState()
    val imoveis by vm.imoveis.collectAsState()
    var restaurarUri by remember { mutableStateOf<Uri?>(null) }
    val aparencia by vm.aparencia.collectAsState()
    var nome by remember { mutableStateOf(aparencia.nome) }
    val data = LocalDate.now().toString()

    val guardarCopia = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        uri?.let { vm.exportarCopia(it) }
    }
    val abrirCopia = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        restaurarUri = uri
    }
    val csvClientes = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        uri?.let { vm.exportarClientesCsv(it) }
    }
    val csvImoveis = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        uri?.let { vm.exportarImoveisCsv(it) }
    }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = { TopAppBar(title = { Text("Mais") }) }
    ) { padding ->
        Column(
            Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Secao("Personalizar") {
                OutlinedTextField(
                    value = nome,
                    onValueChange = {
                        nome = it
                        vm.mudarAparencia(aparencia.copy(nome = it))
                    },
                    label = { Text("O teu nome") },
                    placeholder = { Text("Para o painel te cumprimentar") },
                    leadingIcon = { Icon(Icons.Filled.Person, null) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.size(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Palette, null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Text("Cor da app: ${aparencia.paleta.rotulo}", style = MaterialTheme.typography.bodyLarge)
                }
                Spacer(Modifier.size(10.dp))
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    Paleta.entries.forEach { p ->
                        val escolhida = aparencia.paleta == p
                        Box(
                            Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(corDaPaleta(p))
                                .border(
                                    width = if (escolhida) 3.dp else 0.dp,
                                    color = if (escolhida) MaterialTheme.colorScheme.onSurface else Color.Transparent,
                                    shape = CircleShape
                                )
                                .clickable { vm.mudarAparencia(aparencia.copy(paleta = p)) },
                            contentAlignment = Alignment.Center
                        ) {
                            if (escolhida) Icon(Icons.Filled.Check, contentDescription = p.rotulo, tint = Color.White)
                        }
                    }
                }
                Spacer(Modifier.size(12.dp))
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ModoEcra.entries.forEach { m ->
                        FilterChip(
                            selected = aparencia.modo == m,
                            onClick = { vm.mudarAparencia(aparencia.copy(modo = m)) },
                            label = { Text(m.rotulo) }
                        )
                    }
                }
            }

            Secao("Cópia de segurança") {
                Text(
                    "Os dados ficam só neste telemóvel. Guarda uma cópia regularmente (por exemplo no Google Drive) " +
                        "para não perderes a carteira se mudares ou perderes o telemóvel.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.size(8.dp))
                Opcao(Icons.Filled.Backup, "Guardar cópia de segurança", "${clientes?.size ?: 0} clientes · ${imoveis?.size ?: 0} imóveis") {
                    guardarCopia.launch("carteira-$data.json")
                }
                Opcao(Icons.Filled.Restore, "Restaurar cópia", "Substitui os dados atuais pelos da cópia") {
                    abrirCopia.launch(arrayOf("application/json", "application/octet-stream", "text/plain", "*/*"))
                }
            }

            Secao("Exportar para Excel") {
                Opcao(Icons.Filled.TableChart, "Clientes (CSV)", "Abre no Excel ou Google Sheets") {
                    csvClientes.launch("clientes-$data.csv")
                }
                Opcao(Icons.Filled.TableChart, "Imóveis (CSV)", "Lista completa de angariações") {
                    csvImoveis.launch("imoveis-$data.csv")
                }
            }

            Secao("Lembretes") {
                Text(
                    "Todos os dias por volta das 9h recebes um aviso com os clientes que tens de contactar (data marcada na ficha).",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.size(8.dp))
                Opcao(Icons.Filled.NotificationsActive, "Testar lembrete agora", "Mostra a notificação de hoje") {
                    if (Lembretes.temPermissao(contexto)) {
                        Lembretes.testarAgora(contexto)
                    } else {
                        vm.avisar("Ativa as notificações da app nas definições.")
                        contexto.startActivity(
                            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, contexto.packageName)
                        )
                    }
                }
            }

            Secao("Privacidade") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Lock, null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Text(
                        "Sem contas, sem internet, sem anúncios. Os dados dos teus clientes nunca saem do telemóvel, " +
                            "a não ser que exportes uma cópia. Lembra-te do RGPD: guarda só o necessário e apaga clientes que o peçam.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }

            Secao("Sobre") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Info, null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text("Carteira Imobiliária", fontWeight = FontWeight.SemiBold)
                        Text("Versão 1.0", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }

    restaurarUri?.let { uri ->
        Confirmar(
            "Restaurar cópia?",
            "TODOS os clientes, imóveis e históricos atuais são substituídos pelos da cópia. Se tiveres dúvidas, guarda primeiro uma cópia dos dados atuais.",
            "Restaurar",
            aoConfirmar = { vm.restaurarCopia(uri) },
            aoFechar = { restaurarUri = null }
        )
    }
}

@Composable
private fun Opcao(icone: ImageVector, titulo: String, legenda: String, aoClicar: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = aoClicar)
            .padding(vertical = 10.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icone, null, tint = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(titulo, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
            Text(legenda, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
