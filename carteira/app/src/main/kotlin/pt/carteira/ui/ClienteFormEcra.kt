package pt.carteira.ui

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Category
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Contacts
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocationCity
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Work
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import pt.carteira.core.Moeda
import pt.carteira.core.Validacao
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoCliente
import pt.carteira.data.Financiamento
import pt.carteira.data.OrigemCliente
import pt.carteira.data.TIPOLOGIAS
import pt.carteira.data.TipoCliente
import pt.carteira.data.TipoImovel

private val jsonForm = Json { ignoreUnknownKeys = true; encodeDefaults = true }

/** Guarda o rascunho do formulário ao rodar o ecrã. */
val SaverCliente = Saver<Cliente, String>(
    save = { jsonForm.encodeToString(it) },
    restore = { jsonForm.decodeFromString<Cliente>(it) }
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClienteFormEcra(vm: MainViewModel, nav: NavHostController, id: Long) {
    val contexto = LocalContext.current
    var c by rememberSaveable(stateSaver = SaverCliente) { mutableStateOf(Cliente()) }
    var original by rememberSaveable(stateSaver = SaverCliente) { mutableStateOf(c) }
    var carregado by rememberSaveable { mutableStateOf(id == 0L) }
    var orcMin by rememberSaveable { mutableStateOf("") }
    var orcMax by rememberSaveable { mutableStateOf("") }
    var tentouGuardar by rememberSaveable { mutableStateOf(false) }
    var duplicado by remember { mutableStateOf<Cliente?>(null) }
    var sairSemGuardar by remember { mutableStateOf(false) }

    LaunchedEffect(id) {
        if (!carregado) {
            vm.obterCliente(id)?.let {
                c = it
                original = it
                orcMin = it.orcamentoMin?.toString() ?: ""
                orcMax = it.orcamentoMax?.toString() ?: ""
            }
            carregado = true
        }
    }

    // aviso de telefone repetido
    LaunchedEffect(c.telefone) {
        duplicado = if (c.telefone.filter { it.isDigit() }.length >= 9) vm.duplicado(c.telefone, c.id) else null
    }

    // importar do telemóvel (sem pedir permissões: o Android só nos dá o contacto escolhido)
    val escolherContacto = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val uri = r.data?.data
        if (r.resultCode != Activity.RESULT_OK || uri == null) return@rememberLauncherForActivityResult
        runCatching {
            contexto.contentResolver.query(
                uri,
                arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER),
                null, null, null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nome = cursor.getString(0) ?: ""
                    val numero = cursor.getString(1) ?: ""
                    c = c.copy(
                        nome = c.nome.ifBlank { nome },
                        telefone = if (c.telefone.isBlank()) numero else c.telefone,
                        telefoneAlt = if (c.telefone.isNotBlank() && c.telefoneAlt.isBlank() && numero != c.telefone) numero else c.telefoneAlt
                    )
                }
            }
        }.onFailure { vm.avisar("Não foi possível ler o contacto.") }
    }

    val erroNome = if (tentouGuardar && c.nome.isBlank()) "Obrigatório" else null
    val avisoEmail = if (c.email.isNotBlank() && !Validacao.emailValido(c.email)) "E-mail parece inválido" else null
    val avisoNif = if (c.nif.isNotBlank() && !Validacao.nifValido(c.nif)) "NIF inválido (confirma os dígitos)" else null
    val avisoOrc = run {
        val a = Moeda.ler(orcMin)
        val b = Moeda.ler(orcMax)
        if (a != null && b != null && a > b) "O mínimo é maior que o máximo" else null
    }

    fun montar() = c.copy(orcamentoMin = Moeda.ler(orcMin), orcamentoMax = Moeda.ler(orcMax))
    val alterado = carregado && montar() != original

    fun guardar() {
        tentouGuardar = true
        if (c.nome.isBlank()) return
        vm.guardarCliente(montar()) { novoId ->
            vm.avisar(if (id == 0L) "Cliente adicionado." else "Alterações guardadas.")
            if (id == 0L) {
                nav.popBackStack()
                nav.navigate(Rotas.cliente(novoId))
            } else {
                nav.popBackStack()
            }
        }
    }

    BackHandler(enabled = alterado) { sairSemGuardar = true }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(
                title = { Text(if (id == 0L) "Novo cliente" else "Editar cliente") },
                navigationIcon = {
                    IconButton(onClick = { if (alterado) sairSemGuardar = true else nav.popBackStack() }) {
                        Icon(Icons.Filled.Close, contentDescription = "Fechar")
                    }
                },
                actions = { TextButton(onClick = { guardar() }) { Text("Guardar") } }
            )
        }
    ) { padding ->
        if (!carregado) return@Scaffold
        Column(
            Modifier
                .padding(padding)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (id == 0L) {
                OutlinedButton(
                    onClick = {
                        escolherContacto.launch(Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI))
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.Contacts, null)
                    Spacer(Modifier.width(8.dp))
                    Text("Importar dos contactos do telemóvel")
                }
            }

            Secao("Identificação") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Campo(c.nome, { c = c.copy(nome = it) }, "Nome completo *", icone = Icons.Filled.Person,
                        maiusculas = KeyboardCapitalization.Words, erro = erroNome)
                    Seletor("Tipo de cliente", TipoCliente.entries, c.tipo, { it.rotulo }, { c = c.copy(tipo = it) }, icone = Icons.Filled.Category)
                    Seletor("Estado", EstadoCliente.entries, c.estado, { it.rotulo }, { c = c.copy(estado = it) }, icone = Icons.Filled.Flag)
                    Seletor("Como chegou até ti", OrigemCliente.entries, c.origem, { it.rotulo }, { c = c.copy(origem = it) }, icone = Icons.Filled.Explore)
                }
            }

            Secao("Contactos") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Campo(
                        c.telefone, { c = c.copy(telefone = it) }, "Telemóvel", icone = Icons.Filled.Phone, teclado = KeyboardType.Phone,
                        ajuda = duplicado?.let { "⚠ Já existe: ${it.nome}" }
                    )
                    Campo(c.telefoneAlt, { c = c.copy(telefoneAlt = it) }, "Outro telefone", icone = Icons.Filled.Phone, teclado = KeyboardType.Phone)
                    Campo(c.email, { c = c.copy(email = it.trim()) }, "E-mail", icone = Icons.Filled.Email, teclado = KeyboardType.Email,
                        maiusculas = KeyboardCapitalization.None, erro = avisoEmail)
                    Campo(c.morada, { c = c.copy(morada = it) }, "Morada", icone = Icons.Filled.Home, maiusculas = KeyboardCapitalization.Words)
                    Campo(c.localidade, { c = c.copy(localidade = it) }, "Localidade", icone = Icons.Filled.LocationCity, maiusculas = KeyboardCapitalization.Words)
                    Campo(c.nif, { c = c.copy(nif = it) }, "NIF", icone = Icons.Filled.CreditCard, teclado = KeyboardType.Number, erro = avisoNif)
                    Campo(c.profissao, { c = c.copy(profissao = it) }, "Profissão", icone = Icons.Filled.Work)
                }
            }

            if (c.tipo.procura) {
                Secao("O que procura") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Seletor(
                            "Tipo de imóvel", listOf<TipoImovel?>(null) + TipoImovel.entries, c.tipoImovel,
                            { it?.rotulo ?: "Qualquer" }, { c = c.copy(tipoImovel = it) }, icone = iconeTipo(c.tipoImovel)
                        )
                        Text("Tipologia", style = MaterialTheme.typography.labelLarge)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            TIPOLOGIAS.forEach { t ->
                                FilterChip(
                                    selected = c.tipologia == t,
                                    onClick = { c = c.copy(tipologia = if (c.tipologia == t) "" else t) },
                                    label = { Text(t) }
                                )
                            }
                        }
                        Campo(c.zonas, { c = c.copy(zonas = it) }, "Zonas pretendidas", icone = Icons.Filled.Place,
                            maiusculas = KeyboardCapitalization.Words, ajuda = "Separa por vírgulas: Oeiras, Cascais, Carcavelos")
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Campo(orcMin, { orcMin = it }, "Orçamento mín.", Modifier.weight(1f), teclado = KeyboardType.Number, sufixo = "€")
                            Campo(orcMax, { orcMax = it }, "Orçamento máx.", Modifier.weight(1f), teclado = KeyboardType.Number, sufixo = "€")
                        }
                        val leitura = Moeda.intervalo(Moeda.ler(orcMin), Moeda.ler(orcMax))
                        if (avisoOrc != null || leitura != null) {
                            Text(
                                avisoOrc ?: "= $leitura",
                                style = MaterialTheme.typography.bodySmall,
                                color = if (avisoOrc != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Seletor("Financiamento", Financiamento.entries, c.financiamento, { it.rotulo }, { c = c.copy(financiamento = it) }, icone = Icons.Filled.AccountBalance)
                    }
                }
            }

            Secao("Descrição e notas") {
                Campo(
                    c.descricao, { c = c.copy(descricao = it) }, "Descrição",
                    linhas = 5,
                    ajuda = "Tudo o que interessa: família, prazos, o que gostou/não gostou, disponibilidade para visitas…"
                )
            }

            Secao("Seguimento") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    CampoData("Próximo contacto", c.proximoContacto, { c = c.copy(proximoContacto = it) })
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Star, null, tint = MaterialTheme.colorScheme.secondary)
                        Spacer(Modifier.width(12.dp))
                        Text("Cliente favorito", Modifier.weight(1f))
                        Switch(checked = c.favorito, onCheckedChange = { c = c.copy(favorito = it) })
                    }
                }
            }

            Button(onClick = { guardar() }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                Text(if (id == 0L) "Adicionar cliente" else "Guardar alterações")
            }
            Spacer(Modifier.height(24.dp))
        }
    }

    if (sairSemGuardar) {
        Confirmar(
            "Sair sem guardar?",
            "As alterações feitas a esta ficha perdem-se.",
            "Sair",
            aoConfirmar = { nav.popBackStack() },
            aoFechar = { sairSemGuardar = false }
        )
    }
}
