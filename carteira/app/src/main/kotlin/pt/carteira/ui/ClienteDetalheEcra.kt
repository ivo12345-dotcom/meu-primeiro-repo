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
import androidx.compose.material.icons.filled.AddComment
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Euro
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.HomeWork
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.Work
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import pt.carteira.core.Agenda
import pt.carteira.core.Moeda
import pt.carteira.core.Telefone
import pt.carteira.core.Validacao
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoCliente
import pt.carteira.data.Financiamento
import pt.carteira.data.Imovel
import pt.carteira.data.Interacao
import pt.carteira.data.TipoInteracao

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClienteDetalheEcra(vm: MainViewModel, nav: NavHostController, id: Long) {
    val clienteFlow = remember(id) { vm.cliente(id) }
    val interacoesFlow = remember(id) { vm.interacoesDe(id) }
    val cliente by clienteFlow.collectAsState(initial = null)
    val interacoes by interacoesFlow.collectAsState(initial = emptyList())
    val imoveis by vm.imoveis.collectAsState()
    val contexto = LocalContext.current

    var menu by remember { mutableStateOf(false) }
    var confirmarApagar by remember { mutableStateOf(false) }
    var novaInteracao by rememberSaveable { mutableStateOf(false) }
    var escolherData by remember { mutableStateOf(false) }
    var interacaoApagar by remember { mutableStateOf<Interacao?>(null) }

    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            TopAppBar(
                title = { Text(cliente?.nome ?: "", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.Filled.ArrowBack, contentDescription = "Voltar") } },
                actions = {
                    cliente?.let { c ->
                        IconButton(onClick = { vm.alternarFavorito(c) }) {
                            Icon(
                                if (c.favorito) Icons.Filled.Star else Icons.Filled.StarBorder,
                                contentDescription = "Favorito",
                                tint = if (c.favorito) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        IconButton(onClick = { nav.navigate(Rotas.editarCliente(c.id)) }) { Icon(Icons.Filled.Edit, contentDescription = "Editar") }
                        Box {
                            IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, contentDescription = "Mais") }
                            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                DropdownMenuItem(
                                    text = { Text("Partilhar ficha") },
                                    leadingIcon = { Icon(Icons.Filled.Share, null) },
                                    onClick = { menu = false; Acoes.partilhar(contexto, c.nome, fichaEmTexto(c)) }
                                )
                                if (c.tipo.proprietario) {
                                    DropdownMenuItem(
                                        text = { Text("Angariar imóvel deste cliente") },
                                        leadingIcon = { Icon(Icons.Filled.HomeWork, null) },
                                        onClick = { menu = false; nav.navigate(Rotas.editarImovel(proprietario = c.id)) }
                                    )
                                }
                                DropdownMenuItem(
                                    text = { Text("Apagar cliente", color = MaterialTheme.colorScheme.error) },
                                    leadingIcon = { Icon(Icons.Filled.Delete, null, tint = MaterialTheme.colorScheme.error) },
                                    onClick = { menu = false; confirmarApagar = true }
                                )
                            }
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            if (cliente != null) {
                androidx.compose.material3.ExtendedFloatingActionButton(
                    onClick = { novaInteracao = true },
                    icon = { Icon(Icons.Filled.AddComment, contentDescription = null) },
                    text = { Text("Registar contacto") }
                )
            }
        }
    ) { padding ->
        val c = cliente
        if (c == null) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            return@Scaffold
        }
        val hoje = Formatos.hoje()
        val todosImoveis = imoveis ?: emptyList()
        val compativeis = remember(c, todosImoveis) { vm.imoveisCompativeis(c, todosImoveis) }
        val proprios = remember(c, todosImoveis) { todosImoveis.filter { it.proprietarioId == c.id } }

        LazyColumn(
            modifier = Modifier.padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // ---- cabeçalho
            item {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Avatar(c.nome, 84.dp)
                    Spacer(Modifier.height(10.dp))
                    Text(c.nome, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                    Text(
                        listOfNotNull(c.tipo.rotulo, c.profissao.ifBlank { null }, c.localidade.ifBlank { null }).joinToString(" · "),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                    Spacer(Modifier.height(8.dp))
                    SeletorEstado(c.estado) { vm.mudarEstado(c, it) }
                }
            }

            // ---- ações rápidas
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    val temTel = c.telefone.isNotBlank()
                    AcaoRapida(Icons.Filled.Call, "Ligar", temTel) { Acoes.ligar(contexto, c.telefone) }
                    AcaoRapida(Icons.Filled.Sms, "SMS", temTel) { Acoes.sms(contexto, c.telefone) }
                    AcaoRapida(Icons.Filled.Chat, "WhatsApp", temTel) { Acoes.whatsapp(contexto, c.telefone, "Olá ${c.nome.substringBefore(' ')}, ") }
                    AcaoRapida(Icons.Filled.Email, "E-mail", c.email.isNotBlank()) { Acoes.email(contexto, c.email) }
                    AcaoRapida(Icons.Filled.Map, "Mapa", c.morada.isNotBlank() || c.localidade.isNotBlank()) {
                        Acoes.mapa(contexto, listOf(c.morada, c.localidade).filter { it.isNotBlank() }.joinToString(", "))
                    }
                }
            }

            // ---- próximo contacto
            item {
                Secao("Próximo contacto") {
                    val dia = c.proximoContacto
                    if (dia == null) {
                        Text("Sem data marcada.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                            AssistChip(onClick = { vm.marcarContacto(c, hoje + 1) }, label = { Text("Amanhã") })
                            AssistChip(onClick = { vm.marcarContacto(c, hoje + 3) }, label = { Text("3 dias") })
                            AssistChip(onClick = { vm.marcarContacto(c, hoje + 7) }, label = { Text("1 semana") })
                            AssistChip(onClick = { vm.marcarContacto(c, hoje + 30) }, label = { Text("1 mês") })
                            AssistChip(onClick = { escolherData = true }, label = { Text("Outra data…") }, leadingIcon = { Icon(Icons.Filled.Event, null, Modifier.size(18.dp)) })
                        }
                    } else {
                        val situacao = Agenda.situacao(dia, hoje)
                        val cor = if (situacao == Agenda.Situacao.EM_ATRASO) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Event, null, tint = cor)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(Agenda.relativo(dia, hoje), style = MaterialTheme.typography.titleMedium, color = cor, fontWeight = FontWeight.SemiBold)
                                Text(Formatos.dia(dia), style = MaterialTheme.typography.bodySmall)
                            }
                            TextButton(onClick = { escolherData = true }) { Text("Mudar") }
                            FilledTonalButton(onClick = { vm.marcarContacto(c, null) }) {
                                Icon(Icons.Filled.CheckCircle, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Feito")
                            }
                        }
                    }
                }
            }

            // ---- contactos
            item {
                Secao("Contactos") {
                    if (c.telefone.isNotBlank()) LinhaInfo(Icons.Filled.Phone, "Telemóvel", Telefone.formatar(c.telefone), { Acoes.ligar(contexto, c.telefone) })
                    if (c.telefoneAlt.isNotBlank()) LinhaInfo(Icons.Filled.Phone, "Outro telefone", Telefone.formatar(c.telefoneAlt), { Acoes.ligar(contexto, c.telefoneAlt) })
                    if (c.email.isNotBlank()) LinhaInfo(Icons.Filled.Email, "E-mail", c.email, { Acoes.email(contexto, c.email) })
                    if (c.morada.isNotBlank() || c.localidade.isNotBlank()) {
                        val morada = listOf(c.morada, c.localidade).filter { it.isNotBlank() }.joinToString(", ")
                        LinhaInfo(Icons.Filled.Place, "Morada", morada, { Acoes.mapa(contexto, morada) })
                    }
                    if (c.nif.isNotBlank()) {
                        val valido = Validacao.nifValido(c.nif)
                        LinhaInfo(Icons.Filled.CreditCard, "NIF", c.nif, extra = {
                            Icon(
                                if (valido) Icons.Filled.CheckCircle else Icons.Filled.Error,
                                contentDescription = if (valido) "NIF válido" else "NIF inválido",
                                tint = if (valido) Color(0xFF2E7D32) else MaterialTheme.colorScheme.error,
                                modifier = Modifier.size(20.dp)
                            )
                        })
                    }
                    if (c.profissao.isNotBlank()) LinhaInfo(Icons.Filled.Work, "Profissão", c.profissao)
                    LinhaInfo(Icons.Filled.Explore, "Origem", c.origem.rotulo)
                    if (listOf(c.telefone, c.telefoneAlt, c.email, c.morada, c.localidade, c.nif).all { it.isBlank() }) {
                        Text("Sem contactos. Toca em ✏️ para acrescentar.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            // ---- o que procura
            if (c.tipo.procura) {
                item {
                    Secao("O que procura") {
                        LinhaInfo(iconeTipo(c.tipoImovel), "Imóvel", listOfNotNull(c.tipoImovel?.rotulo ?: "Qualquer tipo", c.tipologia.ifBlank { null }).joinToString(" · "))
                        if (c.zonas.isNotBlank()) LinhaInfo(Icons.Filled.Place, "Zonas", c.zonas)
                        Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)?.let { LinhaInfo(Icons.Filled.Euro, "Orçamento", it) }
                        if (c.financiamento != Financiamento.NAO_INDICADO) LinhaInfo(Icons.Filled.AccountBalance, "Financiamento", c.financiamento.rotulo)
                    }
                }
                item {
                    Secao("Imóveis compatíveis (${compativeis.size})") {
                        if (compativeis.isEmpty()) {
                            Text(
                                if (todosImoveis.isEmpty()) "Ainda não tens imóveis em carteira." else "Nenhum imóvel ativo encaixa neste perfil.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            compativeis.take(8).forEach { par ->
                                LinhaImovelCompativel(par) { nav.navigate(Rotas.imovel(par.item.id)) }
                            }
                        }
                    }
                }
            }

            // ---- imóveis do cliente (proprietário)
            if (c.tipo.proprietario || proprios.isNotEmpty()) {
                item {
                    Secao("Imóveis deste cliente (${proprios.size})", acao = {
                        IconButton(onClick = { nav.navigate(Rotas.editarImovel(proprietario = c.id)) }) {
                            Icon(Icons.Filled.Add, contentDescription = "Angariar imóvel")
                        }
                    }) {
                        if (proprios.isEmpty()) {
                            Text("Nenhum imóvel associado. Toca no + para angariar.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        proprios.forEach { i ->
                            LinhaInfo(iconeTipo(i.tipo), i.estado.rotulo, tituloImovel(i), { nav.navigate(Rotas.imovel(i.id)) })
                        }
                    }
                }
            }

            // ---- descrição
            if (c.descricao.isNotBlank()) {
                item {
                    Secao("Descrição e notas") {
                        Text(c.descricao, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }

            // ---- histórico
            item {
                TituloSecaoLista("Histórico (${interacoes.size})")
            }
            if (interacoes.isEmpty()) {
                item {
                    Text(
                        "Ainda sem registos. Depois de cada chamada, visita ou reunião, toca em \"Registar contacto\".",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 4.dp)
                    )
                }
            }
            items(interacoes, key = { it.id }) { i ->
                LinhaInteracao(i) { interacaoApagar = i }
            }
            item {
                Text(
                    "Cliente desde ${Formatos.diaDe(c.criadoEm)} · atualizado ${Formatos.momento(c.atualizadoEm)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    textAlign = TextAlign.Center
                )
            }
        }

        if (confirmarApagar) {
            Confirmar(
                "Apagar ${c.nome}?",
                "Apaga o cliente e todo o histórico. Os imóveis dele ficam, mas sem proprietário. Não dá para desfazer.",
                "Apagar",
                aoConfirmar = {
                    vm.apagarCliente(c)
                    nav.popBackStack()
                },
                aoFechar = { confirmarApagar = false }
            )
        }
        interacaoApagar?.let { i ->
            Confirmar("Apagar registo?", "${i.tipo.rotulo} de ${Formatos.momento(i.data)}", "Apagar",
                aoConfirmar = { vm.apagarInteracao(i) }, aoFechar = { interacaoApagar = null })
        }
        if (escolherData) {
            DialogoData(c.proximoContacto, aoEscolher = { vm.marcarContacto(c, it) }, aoFechar = { escolherData = false })
        }
        if (novaInteracao) {
            DialogoInteracao(
                cliente = c,
                aoGuardar = { interacao, proximo, alterar -> vm.registarInteracao(interacao, proximo, alterar) },
                aoFechar = { novaInteracao = false }
            )
        }
    }
}

fun tituloImovel(i: Imovel): String {
    val base = i.titulo.ifBlank { listOfNotNull(i.tipo.rotulo, i.tipologia.ifBlank { null }).joinToString(" ") + (if (i.localidade.isNotBlank()) " em ${i.localidade}" else "") }
    val preco = i.preco?.let { " · " + Moeda.compacto(it) } ?: ""
    return base + preco
}

fun fichaEmTexto(c: Cliente): String = buildString {
    appendLine(c.nome)
    appendLine("${c.tipo.rotulo} · ${c.estado.rotulo}")
    if (c.telefone.isNotBlank()) appendLine("Tel.: ${Telefone.formatar(c.telefone)}")
    if (c.telefoneAlt.isNotBlank()) appendLine("Tel. 2: ${Telefone.formatar(c.telefoneAlt)}")
    if (c.email.isNotBlank()) appendLine("E-mail: ${c.email}")
    if (c.localidade.isNotBlank() || c.morada.isNotBlank()) appendLine("Morada: " + listOf(c.morada, c.localidade).filter { it.isNotBlank() }.joinToString(", "))
    if (c.tipo.procura) {
        val procura = listOfNotNull(c.tipoImovel?.rotulo, c.tipologia.ifBlank { null }).joinToString(" ")
        if (procura.isNotBlank()) appendLine("Procura: $procura")
        if (c.zonas.isNotBlank()) appendLine("Zonas: ${c.zonas}")
        Moeda.intervalo(c.orcamentoMin, c.orcamentoMax)?.let { appendLine("Orçamento: $it") }
    }
    if (c.descricao.isNotBlank()) {
        appendLine()
        appendLine(c.descricao)
    }
}.trim()

@Composable
private fun SeletorEstado(atual: EstadoCliente, aoMudar: (EstadoCliente) -> Unit) {
    var aberto by remember { mutableStateOf(false) }
    Box {
        Etiqueta("${atual.rotulo}  ▾", corEstado(atual), Modifier.clip(RoundedCornerShape(50)).clickable { aberto = true })
        DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }) {
            EstadoCliente.entries.forEach { e ->
                DropdownMenuItem(
                    text = { Text(e.rotulo) },
                    leadingIcon = { Box(Modifier.size(12.dp).clip(RoundedCornerShape(6.dp)).background(corEstado(e))) },
                    onClick = { aberto = false; aoMudar(e) }
                )
            }
        }
    }
}

@Composable
private fun AcaoRapida(icone: ImageVector, rotulo: String, ativo: Boolean, aoClicar: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        FilledTonalIconButton(onClick = aoClicar, enabled = ativo, modifier = Modifier.size(52.dp)) {
            Icon(icone, contentDescription = rotulo)
        }
        Spacer(Modifier.height(4.dp))
        Text(
            rotulo,
            style = MaterialTheme.typography.labelSmall,
            color = if (ativo) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
        )
    }
}

@Composable
fun LinhaImovelCompativel(par: Par<Imovel>, aoAbrir: () -> Unit) {
    val i = par.item
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable(onClick = aoAbrir).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(iconeTipo(i.tipo), null, tint = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(tituloImovel(i), style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val notas = (par.resultado.motivos + par.resultado.alertas.map { "⚠ $it" }).joinToString(" · ")
            if (notas.isNotBlank()) Text(notas, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
        }
        Pontuacao(par.resultado.pontos)
    }
}

@Composable
fun Pontuacao(pontos: Int) {
    val cor = when {
        pontos >= 85 -> Color(0xFF2E7D32)
        pontos >= 65 -> Color(0xFFD4A017)
        else -> Color(0xFFFB8C00)
    }
    Etiqueta("$pontos%", cor)
}

@Composable
private fun LinhaInteracao(i: Interacao, aoApagar: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = aoApagar)
            .padding(vertical = 6.dp, horizontal = 4.dp)
    ) {
        Box(
            Modifier.size(36.dp).clip(RoundedCornerShape(18.dp)).background(MaterialTheme.colorScheme.primaryContainer),
            contentAlignment = Alignment.Center
        ) {
            Icon(iconeInteracao(i.tipo), null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row {
                Text(i.tipo.rotulo, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Text(Formatos.momento(i.data), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (i.texto.isNotBlank()) Text(i.texto, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun DialogoInteracao(
    cliente: Cliente,
    aoGuardar: (Interacao, Long?, Boolean) -> Unit,
    aoFechar: () -> Unit
) {
    var tipo by rememberSaveable { mutableStateOf(TipoInteracao.CHAMADA) }
    var texto by rememberSaveable { mutableStateOf("") }
    var proximo by rememberSaveable { mutableStateOf(cliente.proximoContacto) }
    var escolherData by remember { mutableStateOf(false) }
    val hoje = Formatos.hoje()

    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text("Registar contacto") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TipoInteracao.entries.forEach { t ->
                        FilterChip(
                            selected = tipo == t,
                            onClick = { tipo = t },
                            label = { Text(t.rotulo) },
                            leadingIcon = { Icon(iconeInteracao(t), null, Modifier.size(16.dp)) }
                        )
                    }
                }
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it },
                    label = { Text("O que se passou?") },
                    placeholder = { Text("Ex.: Gostou do T2 em Oeiras, quer ver mais 2 opções.") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Próximo contacto", style = MaterialTheme.typography.labelLarge)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = proximo == null, onClick = { proximo = null }, label = { Text("Nenhum") })
                    FilterChip(selected = proximo == hoje + 1, onClick = { proximo = hoje + 1 }, label = { Text("Amanhã") })
                    FilterChip(selected = proximo == hoje + 7, onClick = { proximo = hoje + 7 }, label = { Text("1 semana") })
                    FilterChip(selected = proximo == hoje + 30, onClick = { proximo = hoje + 30 }, label = { Text("1 mês") })
                    val outra = proximo != null && proximo !in listOf(hoje + 1, hoje + 7, hoje + 30)
                    FilterChip(
                        selected = outra,
                        onClick = { escolherData = true },
                        label = { Text(if (outra) Formatos.dia(proximo!!) else "Outra…") }
                    )
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                aoGuardar(Interacao(clienteId = cliente.id, tipo = tipo, texto = texto.trim()), proximo, proximo != cliente.proximoContacto)
                aoFechar()
            }) { Text("Guardar") }
        },
        dismissButton = { TextButton(onClick = aoFechar) { Text("Cancelar") } }
    )
    if (escolherData) DialogoData(proximo, aoEscolher = { proximo = it }, aoFechar = { escolherData = false })
}
