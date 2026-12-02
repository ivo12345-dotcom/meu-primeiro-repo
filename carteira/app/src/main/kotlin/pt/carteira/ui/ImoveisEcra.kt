package pt.carteira.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Bathtub
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Eco
import androidx.compose.material.icons.filled.Euro
import androidx.compose.material.icons.filled.HomeWork
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SquareFoot
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import pt.carteira.core.Moeda
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoImovel
import pt.carteira.data.Imovel
import pt.carteira.data.Negocio

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImoveisEcra(vm: MainViewModel, nav: NavHostController) {
    val todos by vm.imoveis.collectAsState()
    val lista by vm.imoveisFiltrados.collectAsState()
    val filtros by vm.filtrosImoveis.collectAsState()
    val clientes by vm.clientes.collectAsState()

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(title = {
                Column {
                    Text("Imóveis")
                    todos?.let { t ->
                        Text(
                            "${t.count { it.estado.ativo }} ativos · ${t.size} no total",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            })
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { nav.navigate(Rotas.editarImovel()) }) {
                Icon(Icons.Filled.Add, contentDescription = "Novo imóvel")
            }
        }
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            OutlinedTextField(
                value = filtros.pesquisa,
                onValueChange = { vm.filtrarImoveis(filtros.copy(pesquisa = it)) },
                placeholder = { Text("Referência, zona, tipologia…") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                trailingIcon = if (filtros.pesquisa.isNotEmpty()) {
                    { IconButton(onClick = { vm.filtrarImoveis(filtros.copy(pesquisa = "")) }) { Icon(Icons.Filled.Clear, contentDescription = "Limpar") } }
                } else null,
                singleLine = true,
                shape = RoundedCornerShape(28.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)
            )
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Negocio.entries.forEach { n ->
                    FilterChip(
                        selected = filtros.negocio == n,
                        onClick = { vm.filtrarImoveis(filtros.copy(negocio = if (filtros.negocio == n) null else n)) },
                        label = { Text(n.rotulo) }
                    )
                }
                EstadoImovel.entries.forEach { e ->
                    FilterChip(
                        selected = filtros.estado == e,
                        onClick = { vm.filtrarImoveis(filtros.copy(estado = if (filtros.estado == e) null else e)) },
                        label = { Text(e.rotulo) },
                        leadingIcon = { Box(Modifier.size(10.dp).clip(RoundedCornerShape(5.dp)).background(corEstado(e))) }
                    )
                }
            }

            val imoveis = lista
            when {
                imoveis == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                todos.isNullOrEmpty() -> EstadoVazio(
                    Icons.Filled.HomeWork, "Sem imóveis em carteira",
                    "Regista as tuas angariações e a app mostra logo que clientes encaixam em cada uma."
                )
                imoveis.isEmpty() -> EstadoVazio(Icons.Filled.Search, "Nenhum imóvel encontrado", "Experimenta outra pesquisa ou limpa os filtros.")
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 88.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(imoveis, key = { it.id }) { i ->
                        val interessados = remember(i, clientes) { vm.clientesCompativeis(i, clientes ?: emptyList()).size }
                        CartaoImovel(i, interessados) { nav.navigate(Rotas.imovel(i.id)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun CartaoImovel(i: Imovel, interessados: Int, aoAbrir: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = aoAbrir),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(56.dp).clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Icon(iconeTipo(i.tipo), null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.size(30.dp))
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    i.titulo.ifBlank { listOfNotNull(i.tipo.rotulo, i.tipologia.ifBlank { null }).joinToString(" ") },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    listOfNotNull(
                        i.referencia.ifBlank { null }?.let { "Ref. $it" },
                        i.tipologia.ifBlank { null },
                        i.areaUtil?.let { "$it m²" },
                        listOf(i.zona, i.localidade).filter { it.isNotBlank() }.joinToString(", ").ifBlank { null }
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Etiqueta(i.estado.rotulo, corEstado(i.estado))
                    Spacer(Modifier.width(6.dp))
                    Etiqueta(i.negocio.rotulo, MaterialTheme.colorScheme.primary)
                    if (interessados > 0 && i.estado.ativo) {
                        Spacer(Modifier.width(6.dp))
                        Text("👥 $interessados", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary)
                    }
                }
            }
            Spacer(Modifier.width(8.dp))
            Text(
                i.preco?.let { Moeda.compacto(it) + if (i.negocio == Negocio.ARRENDAMENTO) "/mês" else "" } ?: "—",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImovelDetalheEcra(vm: MainViewModel, nav: NavHostController, id: Long) {
    val fluxo = remember(id) { vm.imovel(id) }
    val imovel by fluxo.collectAsState(initial = null)
    val clientes by vm.clientes.collectAsState()
    val contexto = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    var confirmarApagar by remember { mutableStateOf(false) }
    var menuEstado by remember { mutableStateOf(false) }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(
                title = { Text(imovel?.let { it.referencia.ifBlank { it.tipo.rotulo } } ?: "", maxLines = 1) },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.Filled.ArrowBack, contentDescription = "Voltar") } },
                actions = {
                    imovel?.let { i ->
                        IconButton(onClick = { Acoes.partilhar(contexto, tituloImovel(i), imovelEmTexto(i)) }) { Icon(Icons.Filled.Share, "Partilhar") }
                        IconButton(onClick = { nav.navigate(Rotas.editarImovel(i.id)) }) { Icon(Icons.Filled.Edit, "Editar") }
                        Box {
                            IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, "Mais") }
                            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                DropdownMenuItem(
                                    text = { Text("Apagar imóvel", color = MaterialTheme.colorScheme.error) },
                                    leadingIcon = { Icon(Icons.Filled.Delete, null, tint = MaterialTheme.colorScheme.error) },
                                    onClick = { menu = false; confirmarApagar = true }
                                )
                            }
                        }
                    }
                }
            )
        }
    ) { padding ->
        val i = imovel
        if (i == null) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            return@Scaffold
        }
        val todos = clientes ?: emptyList()
        val proprietario = remember(i, todos) { todos.firstOrNull { it.id == i.proprietarioId } }
        val compativeis = remember(i, todos) { vm.clientesCompativeis(i, todos) }

        LazyColumn(
            modifier = Modifier.padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(
                        Modifier.size(84.dp).clip(RoundedCornerShape(24.dp)).background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) { Icon(iconeTipo(i.tipo), null, Modifier.size(44.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer) }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        i.titulo.ifBlank { listOfNotNull(i.tipo.rotulo, i.tipologia.ifBlank { null }).joinToString(" ") },
                        style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold
                    )
                    i.preco?.let {
                        Text(
                            Moeda.formatar(it) + if (i.negocio == Negocio.ARRENDAMENTO) " / mês" else "",
                            style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box {
                            Etiqueta("${i.estado.rotulo}  ▾", corEstado(i.estado), Modifier.clip(RoundedCornerShape(50)).clickable { menuEstado = true })
                            DropdownMenu(expanded = menuEstado, onDismissRequest = { menuEstado = false }) {
                                EstadoImovel.entries.forEach { e ->
                                    DropdownMenuItem(text = { Text(e.rotulo) }, onClick = { menuEstado = false; vm.mudarEstadoImovel(i, e) })
                                }
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Etiqueta(i.negocio.rotulo, MaterialTheme.colorScheme.primary)
                    }
                }
            }

            item {
                Secao("Características") {
                    if (i.referencia.isNotBlank()) LinhaInfo(Icons.Filled.ConfirmationNumber, "Referência", i.referencia)
                    LinhaInfo(iconeTipo(i.tipo), "Tipo", listOfNotNull(i.tipo.rotulo, i.tipologia.ifBlank { null }).joinToString(" · "))
                    if (i.areaUtil != null || i.areaTerreno != null) {
                        LinhaInfo(Icons.Filled.SquareFoot, "Áreas", listOfNotNull(i.areaUtil?.let { "$it m² úteis" }, i.areaTerreno?.let { "$it m² terreno" }).joinToString(" · "))
                    }
                    i.casasBanho?.let { LinhaInfo(Icons.Filled.Bathtub, "Casas de banho", "$it") }
                    i.anoConstrucao?.let { LinhaInfo(Icons.Filled.DateRange, "Ano de construção", "$it") }
                    if (i.certificadoEnergetico.isNotBlank()) LinhaInfo(Icons.Filled.Eco, "Certificado energético", i.certificadoEnergetico)
                    i.preco?.let { p ->
                        i.areaUtil?.takeIf { it > 0 }?.let { a -> LinhaInfo(Icons.Filled.Euro, "Preço por m²", Moeda.formatar(p / a)) }
                    }
                }
            }

            item {
                val local = listOf(i.morada, i.zona, i.localidade).filter { it.isNotBlank() }.joinToString(", ")
                Secao("Localização") {
                    if (local.isBlank()) {
                        Text("Sem localização.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        LinhaInfo(Icons.Filled.Place, "Morada", local, { Acoes.mapa(contexto, local) }, extra = {
                            Icon(Icons.Filled.Map, "Abrir no mapa", tint = MaterialTheme.colorScheme.primary)
                        })
                    }
                }
            }

            item {
                Secao("Proprietário") {
                    if (proprietario == null) {
                        Text("Sem proprietário associado. Edita o imóvel para escolher um cliente.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    } else {
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable { nav.navigate(Rotas.cliente(proprietario.id)) }.padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Avatar(proprietario.nome, 40.dp)
                            Spacer(Modifier.width(12.dp))
                            Text(proprietario.nome, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                            if (proprietario.telefone.isNotBlank()) {
                                IconButton(onClick = { Acoes.ligar(contexto, proprietario.telefone) }) { Icon(Icons.Filled.Call, "Ligar", tint = MaterialTheme.colorScheme.primary) }
                            }
                        }
                    }
                }
            }

            if (i.descricao.isNotBlank()) {
                item { Secao("Descrição") { Text(i.descricao, style = MaterialTheme.typography.bodyLarge) } }
            }

            item {
                Secao("Clientes interessados (${compativeis.size})") {
                    if (!i.estado.ativo) {
                        Text("Imóvel ${i.estado.rotulo.lowercase()}.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    } else if (compativeis.isEmpty()) {
                        Text("Nenhum cliente ativo procura algo assim (ainda).", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    } else {
                        compativeis.forEach { par -> LinhaClienteCompativel(par.item, par.resultado.pontos, nav, i) }
                    }
                }
            }
        }

        if (confirmarApagar) {
            Confirmar(
                "Apagar imóvel?", "Esta ação não dá para desfazer.", "Apagar",
                aoConfirmar = { vm.apagarImovel(i); nav.popBackStack() },
                aoFechar = { confirmarApagar = false }
            )
        }
    }
}

@Composable
private fun LinhaClienteCompativel(c: Cliente, pontos: Int, nav: NavHostController, imovel: Imovel) {
    val contexto = LocalContext.current
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable { nav.navigate(Rotas.cliente(c.id)) }.padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Avatar(c.nome, 38.dp)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(c.nome, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(c.estado.rotulo, Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Pontuacao(pontos)
        if (c.telefone.isNotBlank()) {
            IconButton(onClick = {
                Acoes.whatsapp(contexto, c.telefone, "Olá ${c.nome.substringBefore(' ')}, tenho um imóvel que pode interessar-lhe: ${tituloImovel(imovel)}.")
            }) { Icon(Icons.Filled.Chat, "WhatsApp", tint = MaterialTheme.colorScheme.primary) }
        }
    }
}

fun imovelEmTexto(i: Imovel): String = buildString {
    appendLine(i.titulo.ifBlank { listOfNotNull(i.tipo.rotulo, i.tipologia.ifBlank { null }).joinToString(" ") })
    if (i.referencia.isNotBlank()) appendLine("Ref.: ${i.referencia}")
    appendLine("${i.negocio.rotulo} · ${i.estado.rotulo}")
    i.preco?.let { appendLine("Preço: " + Moeda.formatar(it) + if (i.negocio == Negocio.ARRENDAMENTO) "/mês" else "") }
    val areas = listOfNotNull(i.areaUtil?.let { "$it m² úteis" }, i.areaTerreno?.let { "$it m² terreno" })
    if (areas.isNotEmpty()) appendLine("Área: " + areas.joinToString(" · "))
    i.casasBanho?.let { appendLine("Casas de banho: $it") }
    i.anoConstrucao?.let { appendLine("Ano: $it") }
    if (i.certificadoEnergetico.isNotBlank()) appendLine("Certificado energético: ${i.certificadoEnergetico}")
    val local = listOf(i.zona, i.localidade).filter { it.isNotBlank() }.joinToString(", ")
    if (local.isNotBlank()) appendLine("Localização: $local")
    if (i.descricao.isNotBlank()) {
        appendLine()
        appendLine(i.descricao)
    }
}.trim()

