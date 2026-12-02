package pt.carteira.ui

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocationCity
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Title
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import pt.carteira.core.Moeda
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoImovel
import pt.carteira.data.Imovel
import pt.carteira.data.Negocio
import pt.carteira.data.TIPOLOGIAS
import pt.carteira.data.TipoImovel

private val jsonImovel = Json { ignoreUnknownKeys = true; encodeDefaults = true }

val SaverImovel = Saver<Imovel, String>(
    save = { jsonImovel.encodeToString(it) },
    restore = { jsonImovel.decodeFromString<Imovel>(it) }
)

private val CERTIFICADOS = listOf("A+", "A", "B", "B-", "C", "D", "E", "F", "Isento")

/** Texto numérico de um campo -> Int (aceita "120 m2", "1.200"). */
private fun inteiro(t: String): Int? = t.filter { it.isDigit() }.take(9).toIntOrNull()

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImovelFormEcra(vm: MainViewModel, nav: NavHostController, id: Long, proprietarioInicial: Long) {
    val clientes by vm.clientes.collectAsState()
    var i by rememberSaveable(stateSaver = SaverImovel) {
        mutableStateOf(Imovel(proprietarioId = proprietarioInicial.takeIf { it > 0 }))
    }
    var original by rememberSaveable(stateSaver = SaverImovel) { mutableStateOf(i) }
    var carregado by rememberSaveable { mutableStateOf(id == 0L) }
    var preco by rememberSaveable { mutableStateOf("") }
    var area by rememberSaveable { mutableStateOf("") }
    var terreno by rememberSaveable { mutableStateOf("") }
    var wc by rememberSaveable { mutableStateOf("") }
    var ano by rememberSaveable { mutableStateOf("") }
    var sairSemGuardar by remember { mutableStateOf(false) }

    LaunchedEffect(id) {
        if (!carregado) {
            vm.obterImovel(id)?.let {
                i = it
                original = it
                preco = it.preco?.toString() ?: ""
                area = it.areaUtil?.toString() ?: ""
                terreno = it.areaTerreno?.toString() ?: ""
                wc = it.casasBanho?.toString() ?: ""
                ano = it.anoConstrucao?.toString() ?: ""
            }
            carregado = true
        }
    }

    fun montar() = i.copy(
        preco = Moeda.ler(preco),
        areaUtil = inteiro(area),
        areaTerreno = inteiro(terreno),
        casasBanho = inteiro(wc),
        anoConstrucao = inteiro(ano)
    )
    val alterado = carregado && montar() != original

    fun guardar() {
        vm.guardarImovel(montar()) { novoId ->
            vm.avisar(if (id == 0L) "Imóvel adicionado." else "Alterações guardadas.")
            nav.popBackStack()
            if (id == 0L) nav.navigate(Rotas.imovel(novoId))
        }
    }

    BackHandler(enabled = alterado) { sairSemGuardar = true }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(
                title = { Text(if (id == 0L) "Novo imóvel" else "Editar imóvel") },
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
            Secao("Imóvel") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Campo(i.titulo, { i = i.copy(titulo = it) }, "Título", icone = Icons.Filled.Title,
                        ajuda = "Ex.: T3 renovado com vista rio")
                    Campo(i.referencia, { i = i.copy(referencia = it) }, "Referência", icone = Icons.Filled.ConfirmationNumber,
                        maiusculas = KeyboardCapitalization.Characters)
                    Seletor("Tipo", TipoImovel.entries, i.tipo, { it.rotulo }, { i = i.copy(tipo = it) }, icone = iconeTipo(i.tipo))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Seletor("Negócio", Negocio.entries, i.negocio, { it.rotulo }, { i = i.copy(negocio = it) }, Modifier.weight(1f), icone = Icons.Filled.LocalOffer)
                        Seletor("Estado", EstadoImovel.entries, i.estado, { it.rotulo }, { i = i.copy(estado = it) }, Modifier.weight(1f), icone = Icons.Filled.Flag)
                    }
                    Text("Tipologia", style = MaterialTheme.typography.labelLarge)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        TIPOLOGIAS.forEach { t ->
                            FilterChip(
                                selected = i.tipologia == t,
                                onClick = { i = i.copy(tipologia = if (i.tipologia == t) "" else t) },
                                label = { Text(t) }
                            )
                        }
                    }
                }
            }

            Secao("Valores e áreas") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Campo(preco, { preco = it }, if (i.negocio == Negocio.ARRENDAMENTO) "Renda mensal" else "Preço",
                        teclado = KeyboardType.Number, sufixo = "€",
                        ajuda = Moeda.ler(preco)?.let { "= " + Moeda.formatar(it) })
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Campo(area, { area = it }, "Área útil", Modifier.weight(1f), teclado = KeyboardType.Number, sufixo = "m²")
                        Campo(terreno, { terreno = it }, "Terreno", Modifier.weight(1f), teclado = KeyboardType.Number, sufixo = "m²")
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Campo(wc, { wc = it }, "Casas de banho", Modifier.weight(1f), teclado = KeyboardType.Number)
                        Campo(ano, { ano = it }, "Ano construção", Modifier.weight(1f), teclado = KeyboardType.Number)
                    }
                    Text("Certificado energético", style = MaterialTheme.typography.labelLarge)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        CERTIFICADOS.forEach { ce ->
                            FilterChip(
                                selected = i.certificadoEnergetico == ce,
                                onClick = { i = i.copy(certificadoEnergetico = if (i.certificadoEnergetico == ce) "" else ce) },
                                label = { Text(ce) }
                            )
                        }
                    }
                }
            }

            Secao("Localização") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Campo(i.localidade, { i = i.copy(localidade = it) }, "Localidade / concelho", icone = Icons.Filled.LocationCity,
                        maiusculas = KeyboardCapitalization.Words)
                    Campo(i.zona, { i = i.copy(zona = it) }, "Zona / freguesia", icone = Icons.Filled.Place,
                        maiusculas = KeyboardCapitalization.Words)
                    Campo(i.morada, { i = i.copy(morada = it) }, "Morada", icone = Icons.Filled.Home,
                        maiusculas = KeyboardCapitalization.Words)
                }
            }

            Secao("Proprietário") {
                val opcoes: List<Cliente?> = listOf<Cliente?>(null) + (clientes ?: emptyList())
                val atual = opcoes.firstOrNull { it?.id == i.proprietarioId }
                Seletor("Cliente proprietário", opcoes, atual, { it?.nome ?: "Nenhum" }, { i = i.copy(proprietarioId = it?.id) }, icone = Icons.Filled.Person)
            }

            Secao("Descrição") {
                Campo(i.descricao, { i = i.copy(descricao = it) }, "Descrição", linhas = 5,
                    ajuda = "Acabamentos, exposição solar, estacionamento, condomínio, notas da angariação…")
            }

            Button(onClick = { guardar() }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                Text(if (id == 0L) "Adicionar imóvel" else "Guardar alterações")
            }
            Spacer(Modifier.height(24.dp))
        }
    }

    if (sairSemGuardar) {
        Confirmar(
            "Sair sem guardar?", "As alterações a este imóvel perdem-se.", "Sair",
            aoConfirmar = { nav.popBackStack() },
            aoFechar = { sairSemGuardar = false }
        )
    }
}
