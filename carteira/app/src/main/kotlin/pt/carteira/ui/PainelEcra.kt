package pt.carteira.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.HomeWork
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.Button
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import pt.carteira.core.Agenda
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoCliente
import java.time.LocalTime

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PainelEcra(vm: MainViewModel, nav: NavHostController) {
    val clientes by vm.clientes.collectAsState()
    val imoveis by vm.imoveis.collectAsState()
    val recentes by vm.interacoesRecentes.collectAsState()
    val aparencia by vm.aparencia.collectAsState()
    val contexto = LocalContext.current
    val comportamento = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
    val hoje = Formatos.hoje()

    val saudacao = remember {
        when (LocalTime.now().hour) {
            in 5..12 -> "Bom dia"
            in 13..19 -> "Boa tarde"
            else -> "Boa noite"
        }
    }

    Scaffold(
        modifier = Modifier.nestedScroll(comportamento.nestedScrollConnection),
        contentWindowInsets = WindowInsets(0),
        topBar = {
            LargeTopAppBar(
                title = {
                    Column {
                        val nome = aparencia.nome.trim().substringBefore(' ')
                        Text(if (nome.isBlank()) saudacao else "$saudacao, $nome", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            Formatos.hojePorExtenso(),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1
                        )
                    }
                },
                scrollBehavior = comportamento
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { nav.navigate(Rotas.editarCliente()) },
                icon = { Icon(Icons.Filled.PersonAdd, contentDescription = null) },
                text = { Text("Novo cliente") }
            )
        }
    ) { padding ->
        val lista = clientes
        if (lista == null || imoveis == null) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            return@Scaffold
        }
        if (lista.isEmpty()) {
            EstadoVazio(
                icone = Icons.Filled.People,
                titulo = "Bem-vinda à tua carteira ✨",
                texto = "Adiciona o teu primeiro cliente: contactos, o que procura, orçamento e notas — tudo arrumadinho num só sítio.",
                modifier = Modifier.padding(padding)
            ) {
                Button(onClick = { nav.navigate(Rotas.editarCliente()) }) {
                    Icon(Icons.Filled.Add, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Adicionar cliente")
                }
            }
            return@Scaffold
        }

        val ativos = lista.count { it.estado.ativo }
        val negociacao = lista.count { it.estado == EstadoCliente.NEGOCIACAO }
        val disponiveis = imoveis!!.count { it.estado.ativo }
        val pendentes = lista.filter { it.estado.ativo && it.proximoContacto != null && it.proximoContacto <= hoje + 7 }
            .sortedBy { it.proximoContacto }
        val atrasados = pendentes.count { it.proximoContacto!! < hoje }
        val nomes = lista.associate { it.id to it.nome }

        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = padding.calculateTopPadding() + 4.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // ---- números
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Indicador("Clientes ativos", "$ativos", "de ${lista.size}", Icons.Filled.People, MaterialTheme.colorScheme.primary, Modifier.weight(1f)) {
                        vm.filtrarClientes(FiltrosClientes())
                        nav.irParaAba(Rotas.CLIENTES)
                    }
                    Indicador("Em negociação", "$negociacao", "negócios quentes", Icons.Filled.TrendingUp, corEstado(EstadoCliente.NEGOCIACAO), Modifier.weight(1f)) {
                        vm.filtrarClientes(FiltrosClientes(estado = EstadoCliente.NEGOCIACAO))
                        nav.irParaAba(Rotas.CLIENTES)
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Indicador("Imóveis ativos", "$disponiveis", "em carteira", Icons.Filled.HomeWork, MaterialTheme.colorScheme.secondary, Modifier.weight(1f)) {
                        nav.irParaAba(Rotas.IMOVEIS)
                    }
                    Indicador(
                        "Em atraso", "$atrasados", "contactos por fazer", Icons.Filled.Warning,
                        if (atrasados > 0) MaterialTheme.colorScheme.error else Color(0xFF2E7D32), Modifier.weight(1f)
                    ) {}
                }
            }

            // ---- funil
            item {
                Secao("Funil de clientes") {
                    val maximo = (EstadoCliente.entries.maxOf { e -> lista.count { it.estado == e } }).coerceAtLeast(1)
                    EstadoCliente.entries.forEach { estado ->
                        val n = lista.count { it.estado == estado }
                        BarraFunil(estado.rotulo, n, n.toFloat() / maximo, corEstado(estado)) {
                            vm.filtrarClientes(FiltrosClientes(estado = estado))
                            nav.irParaAba(Rotas.CLIENTES)
                        }
                    }
                }
            }

            // ---- agenda
            item {
                Secao("Agenda · próximos 7 dias") {
                    if (pendentes.isEmpty()) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = Color(0xFF2E7D32))
                            Spacer(Modifier.width(10.dp))
                            Text("Nada agendado. Marca o próximo contacto na ficha de cada cliente.", style = MaterialTheme.typography.bodyMedium)
                        }
                    } else {
                        pendentes.take(12).forEach { c ->
                            LinhaAgenda(c, hoje, aoAbrir = { nav.navigate(Rotas.cliente(c.id)) }, aoLigar = {
                                Acoes.ligar(contexto, c.telefone)
                            })
                        }
                        if (pendentes.size > 12) {
                            Text("+ ${pendentes.size - 12} clientes", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                        }
                    }
                }
            }

            // ---- atividade
            if (recentes.isNotEmpty()) {
                item {
                    Secao("Atividade recente") {
                        recentes.forEach { i ->
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { nav.navigate(Rotas.cliente(i.clienteId)) }
                                    .padding(vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(iconeInteracao(i.tipo), contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        "${i.tipo.rotulo} · ${nomes[i.clienteId] ?: "?"}",
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (i.texto.isNotBlank()) {
                                        Text(i.texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                                Text(Formatos.diaDe(i.data), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Indicador(
    titulo: String,
    valor: String,
    legenda: String,
    icone: ImageVector,
    cor: Color,
    modifier: Modifier = Modifier,
    aoClicar: () -> Unit
) {
    Card(
        modifier = modifier.clickable(onClick = aoClicar),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.padding(14.dp)) {
            Box(
                Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(cor.copy(alpha = 0.15f)),
                contentAlignment = Alignment.Center
            ) { Icon(icone, contentDescription = null, tint = cor, modifier = Modifier.size(20.dp)) }
            Spacer(Modifier.height(10.dp))
            Text(valor, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text(titulo, style = MaterialTheme.typography.labelLarge)
            Text(legenda, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun BarraFunil(rotulo: String, n: Int, fracao: Float, cor: Color, aoClicar: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = aoClicar)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(rotulo, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(128.dp), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Box(
            Modifier
                .weight(1f)
                .height(14.dp)
                .clip(RoundedCornerShape(7.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant)
        ) {
            if (n > 0) {
                Box(
                    Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(fracao.coerceIn(0.04f, 1f))
                        .clip(RoundedCornerShape(7.dp))
                        .background(cor)
                )
            }
        }
        Text("$n", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, modifier = Modifier.width(36.dp).padding(start = 10.dp))
    }
}

@Composable
private fun LinhaAgenda(c: Cliente, hoje: Long, aoAbrir: () -> Unit, aoLigar: () -> Unit) {
    val dia = c.proximoContacto ?: hoje
    val situacao = Agenda.situacao(dia, hoje)
    val cor = when (situacao) {
        Agenda.Situacao.EM_ATRASO -> MaterialTheme.colorScheme.error
        Agenda.Situacao.HOJE -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = aoAbrir)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Avatar(c.nome, 38.dp)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(c.nome, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(Agenda.relativo(dia, hoje) + " · " + c.estado.rotulo, style = MaterialTheme.typography.bodySmall, color = cor)
        }
        if (c.telefone.isNotBlank()) {
            IconButton(onClick = aoLigar) { Icon(Icons.Filled.Call, contentDescription = "Ligar", tint = MaterialTheme.colorScheme.primary) }
        }
    }
}
