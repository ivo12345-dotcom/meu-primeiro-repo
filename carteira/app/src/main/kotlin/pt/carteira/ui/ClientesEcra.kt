package pt.carteira.ui

import androidx.compose.foundation.ExperimentalFoundationApi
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import pt.carteira.core.Agenda
import pt.carteira.core.Moeda
import pt.carteira.core.Telefone
import pt.carteira.core.Texto
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoCliente
import pt.carteira.data.TipoCliente

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun ClientesEcra(vm: MainViewModel, nav: NavHostController) {
    val todos by vm.clientes.collectAsState()
    val lista by vm.clientesFiltrados.collectAsState()
    val filtros by vm.filtrosClientes.collectAsState()
    val contexto = LocalContext.current
    val estadoLista = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val hoje = Formatos.hoje()

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(title = {
                Column {
                    Text("Clientes")
                    todos?.let {
                        Text(
                            if (lista != null && lista!!.size != it.size) "${lista!!.size} de ${it.size}" else "${it.size} na carteira",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            })
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { nav.navigate(Rotas.editarCliente()) }) {
                Icon(Icons.Filled.PersonAdd, contentDescription = "Novo cliente")
            }
        }
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            // ---- pesquisa
            OutlinedTextField(
                value = filtros.pesquisa,
                onValueChange = { vm.filtrarClientes(filtros.copy(pesquisa = it)) },
                placeholder = { Text("Nome, telefone, zona, notas…") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                trailingIcon = if (filtros.pesquisa.isNotEmpty()) {
                    { IconButton(onClick = { vm.filtrarClientes(filtros.copy(pesquisa = "")) }) { Icon(Icons.Filled.Clear, contentDescription = "Limpar") } }
                } else null,
                singleLine = true,
                shape = RoundedCornerShape(28.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)
            )

            // ---- filtros
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = filtros.soFavoritos,
                    onClick = { vm.filtrarClientes(filtros.copy(soFavoritos = !filtros.soFavoritos)) },
                    label = { Text("Favoritos") },
                    leadingIcon = { Icon(Icons.Filled.Star, contentDescription = null, modifier = Modifier.size(18.dp)) }
                )
                EstadoCliente.entries.forEach { e ->
                    FilterChip(
                        selected = filtros.estado == e,
                        onClick = { vm.filtrarClientes(filtros.copy(estado = if (filtros.estado == e) null else e)) },
                        label = { Text(e.rotulo) },
                        leadingIcon = { Box(Modifier.size(10.dp).clip(RoundedCornerShape(5.dp)).background(corEstado(e))) },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = corEstado(e).copy(alpha = 0.2f))
                    )
                }
            }
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                TipoCliente.entries.forEach { t ->
                    FilterChip(
                        selected = filtros.tipo == t,
                        onClick = { vm.filtrarClientes(filtros.copy(tipo = if (filtros.tipo == t) null else t)) },
                        label = { Text(t.rotulo) }
                    )
                }
                if (filtros.ativos) {
                    TextButton(onClick = { vm.filtrarClientes(FiltrosClientes(pesquisa = filtros.pesquisa)) }) { Text("Limpar filtros") }
                }
            }

            val clientes = lista
            when {
                clientes == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                todos.isNullOrEmpty() -> EstadoVazio(
                    Icons.Filled.People, "Ainda sem clientes",
                    "Toca no + para adicionar o primeiro. Também podes importar um contacto do telemóvel."
                )
                clientes.isEmpty() -> EstadoVazio(Icons.Filled.Search, "Nenhum cliente encontrado", "Experimenta outra pesquisa ou limpa os filtros.")
                else -> {
                    val grupos = remember(clientes) { clientes.groupBy { Texto.letraIndice(it.nome) } }
                    // posição de cada letra na lista (cabeçalho + itens)
                    val posicoes = remember(grupos) {
                        var i = 0
                        grupos.map { (letra, itens) -> (letra to i).also { i += itens.size + 1 } }.toMap()
                    }
                    Row(Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = estadoLista,
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(bottom = 88.dp)
                        ) {
                            grupos.forEach { (letra, itens) ->
                                stickyHeader(key = "letra_$letra") {
                                    Surface(color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                                        Text(
                                            letra.toString(),
                                            modifier = Modifier.padding(start = 20.dp, top = 8.dp, bottom = 4.dp),
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                                items(itens, key = { it.id }) { c ->
                                    LinhaCliente(
                                        c, hoje,
                                        aoAbrir = { nav.navigate(Rotas.cliente(c.id)) },
                                        aoLigar = { Acoes.ligar(contexto, c.telefone) }
                                    )
                                    HorizontalDivider(Modifier.padding(start = 76.dp), color = MaterialTheme.colorScheme.surfaceVariant)
                                }
                            }
                        }
                        // ---- índice A-Z
                        if (grupos.size > 3) {
                            Column(
                                Modifier.fillMaxHeight().padding(end = 4.dp, bottom = 88.dp).width(22.dp),
                                verticalArrangement = Arrangement.SpaceEvenly,
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                grupos.keys.forEach { letra ->
                                    Text(
                                        letra.toString(),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(4.dp))
                                            .clickable { scope.launch { estadoLista.scrollToItem(posicoes[letra] ?: 0) } }
                                            .padding(horizontal = 4.dp, vertical = 1.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun LinhaCliente(c: Cliente, hoje: Long, aoAbrir: () -> Unit, aoLigar: (() -> Unit)?) {
    val detalhe = buildList {
        add(c.tipo.rotulo)
        if (c.tipo.procura) {
            val procura = listOfNotNull(
                c.tipoImovel?.rotulo,
                c.tipologia.ifBlank { null },
                Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)
            ).joinToString(" ")
            if (procura.isNotBlank()) add(procura)
        }
        if (c.localidade.isNotBlank()) add(c.localidade)
    }.joinToString(" · ")

    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = aoAbrir)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Avatar(c.nome)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    c.nome,
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (c.favorito) {
                    Spacer(Modifier.width(4.dp))
                    Icon(Icons.Filled.Star, contentDescription = "Favorito", tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(16.dp))
                }
            }
            Text(detalhe, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                Etiqueta(c.estado.rotulo, corEstado(c.estado))
                val dia = c.proximoContacto
                if (dia != null && c.estado.ativo) {
                    val situacao = Agenda.situacao(dia, hoje)
                    if (situacao != Agenda.Situacao.MAIS_TARDE) {
                        Spacer(Modifier.width(6.dp))
                        Text(
                            "📅 " + Agenda.relativo(dia, hoje),
                            style = MaterialTheme.typography.labelSmall,
                            color = if (situacao == Agenda.Situacao.EM_ATRASO) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }
        if (aoLigar != null && c.telefone.isNotBlank()) {
            IconButton(onClick = aoLigar) {
                Icon(Icons.Filled.Call, contentDescription = "Ligar a ${Telefone.formatar(c.telefone)}", tint = MaterialTheme.colorScheme.primary)
            }
        }
    }
}
