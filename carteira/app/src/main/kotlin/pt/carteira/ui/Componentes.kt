package pt.carteira.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Park
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.House
import androidx.compose.material.icons.filled.Landscape
import androidx.compose.material.icons.filled.LocationCity
import androidx.compose.material.icons.filled.Note
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Store
import androidx.compose.material.icons.filled.Home
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import pt.carteira.core.Texto
import pt.carteira.data.EstadoCliente
import pt.carteira.data.EstadoImovel
import pt.carteira.data.TipoImovel
import pt.carteira.data.TipoInteracao

// ---------------------------------------------------------------- cores

fun corEstado(estado: EstadoCliente): Color = when (estado) {
    EstadoCliente.LEAD -> Color(0xFF1E88E5)
    EstadoCliente.CONTACTADO -> Color(0xFF8E24AA)
    EstadoCliente.VISITAS -> Color(0xFFFB8C00)
    EstadoCliente.NEGOCIACAO -> Color(0xFFD4A017)
    EstadoCliente.FECHADO -> Color(0xFF2E7D32)
    EstadoCliente.PERDIDO -> Color(0xFF78909C)
}

fun corEstado(estado: EstadoImovel): Color = when (estado) {
    EstadoImovel.DISPONIVEL -> Color(0xFF2E7D32)
    EstadoImovel.RESERVADO -> Color(0xFFFB8C00)
    EstadoImovel.VENDIDO -> Color(0xFF1E88E5)
    EstadoImovel.ARRENDADO -> Color(0xFF8E24AA)
    EstadoImovel.RETIRADO -> Color(0xFF78909C)
}

private val paletaAvatar = listOf(
    Color(0xFF1B4F5C), Color(0xFF8C6D1F), Color(0xFF6A4C93), Color(0xFF2E7D32),
    Color(0xFFC0392B), Color(0xFF1565C0), Color(0xFF00897B), Color(0xFFAD1457)
)

fun corAvatar(nome: String): Color = paletaAvatar[(Texto.normalizar(nome).hashCode() and 0x7fffffff) % paletaAvatar.size]

fun iconeTipo(tipo: TipoImovel?): ImageVector = when (tipo) {
    TipoImovel.APARTAMENTO -> Icons.Filled.Apartment
    TipoImovel.MORADIA -> Icons.Filled.House
    TipoImovel.TERRENO -> Icons.Filled.Landscape
    TipoImovel.LOJA -> Icons.Filled.Store
    TipoImovel.ESCRITORIO -> Icons.Filled.Business
    TipoImovel.ARMAZEM -> Icons.Filled.Store
    TipoImovel.QUINTA -> Icons.Filled.Park
    TipoImovel.GARAGEM -> Icons.Filled.DirectionsCar
    TipoImovel.PREDIO -> Icons.Filled.LocationCity
    else -> Icons.Filled.Home
}

fun iconeInteracao(tipo: TipoInteracao): ImageVector = when (tipo) {
    TipoInteracao.CHAMADA -> Icons.Filled.Call
    TipoInteracao.MENSAGEM -> Icons.Filled.Chat
    TipoInteracao.EMAIL -> Icons.Filled.Email
    TipoInteracao.VISITA -> Icons.Filled.Home
    TipoInteracao.REUNIAO -> Icons.Filled.People
    TipoInteracao.PROPOSTA -> Icons.Filled.Description
    TipoInteracao.NOTA -> Icons.Filled.Note
}

// ---------------------------------------------------------------- peças

@Composable
fun Avatar(nome: String, tamanho: Dp = 44.dp) {
    Box(
        modifier = Modifier
            .size(tamanho)
            .clip(CircleShape)
            .background(corAvatar(nome)),
        contentAlignment = Alignment.Center
    ) {
        Text(
            Texto.iniciais(nome),
            color = Color.White,
            fontWeight = FontWeight.SemiBold,
            fontSize = (tamanho.value * 0.38f).sp
        )
    }
}

@Composable
fun Etiqueta(texto: String, cor: Color, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(50),
        color = cor.copy(alpha = 0.15f),
        contentColor = cor
    ) {
        Text(
            texto,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }
}

@Composable
fun Secao(titulo: String, modifier: Modifier = Modifier, acao: (@Composable () -> Unit)? = null, conteudo: @Composable () -> Unit) {
    Card(
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    titulo.uppercase(),
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f)
                )
                acao?.invoke()
            }
            Spacer(Modifier.height(8.dp))
            conteudo()
        }
    }
}

@Composable
fun LinhaInfo(
    icone: ImageVector,
    rotulo: String,
    valor: String,
    aoClicar: (() -> Unit)? = null,
    extra: (@Composable () -> Unit)? = null
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .then(if (aoClicar != null) Modifier.clickable(onClick = aoClicar) else Modifier)
            .padding(vertical = 8.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icone, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(rotulo, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(valor, style = MaterialTheme.typography.bodyLarge)
        }
        extra?.invoke()
    }
}

@Composable
fun EstadoVazio(icone: ImageVector, titulo: String, texto: String, modifier: Modifier = Modifier, acao: (@Composable () -> Unit)? = null) {
    Column(
        modifier = modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            Modifier.size(88.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer),
            contentAlignment = Alignment.Center
        ) {
            Icon(icone, contentDescription = null, modifier = Modifier.size(44.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
        }
        Spacer(Modifier.height(16.dp))
        Text(titulo, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(texto, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        if (acao != null) {
            Spacer(Modifier.height(16.dp))
            acao()
        }
    }
}

@Composable
fun Campo(
    valor: String,
    aoMudar: (String) -> Unit,
    rotulo: String,
    modifier: Modifier = Modifier,
    icone: ImageVector? = null,
    teclado: KeyboardType = KeyboardType.Text,
    maiusculas: KeyboardCapitalization = KeyboardCapitalization.Sentences,
    linhas: Int = 1,
    erro: String? = null,
    ajuda: String? = null,
    sufixo: String? = null
) {
    OutlinedTextField(
        value = valor,
        onValueChange = aoMudar,
        label = { Text(rotulo) },
        modifier = modifier.fillMaxWidth(),
        leadingIcon = icone?.let { { Icon(it, contentDescription = null) } },
        trailingIcon = if (valor.isNotEmpty() && linhas == 1) {
            { IconButton(onClick = { aoMudar("") }) { Icon(Icons.Filled.Clear, contentDescription = "Limpar") } }
        } else null,
        suffix = sufixo?.let { { Text(it) } },
        singleLine = linhas == 1,
        minLines = linhas,
        isError = erro != null,
        supportingText = (erro ?: ajuda)?.let { { Text(it) } },
        keyboardOptions = KeyboardOptions(keyboardType = teclado, capitalization = maiusculas)
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> Seletor(
    rotulo: String,
    opcoes: List<T>,
    selecionado: T,
    texto: (T) -> String,
    aoEscolher: (T) -> Unit,
    modifier: Modifier = Modifier,
    icone: ImageVector? = null
) {
    var aberto by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = aberto, onExpandedChange = { aberto = it }, modifier = modifier) {
        OutlinedTextField(
            value = texto(selecionado),
            onValueChange = {},
            readOnly = true,
            label = { Text(rotulo) },
            leadingIcon = icone?.let { { Icon(it, contentDescription = null) } },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = aberto) },
            modifier = Modifier.menuAnchor().fillMaxWidth()
        )
        ExposedDropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }) {
            opcoes.forEach { opcao ->
                DropdownMenuItem(
                    text = { Text(texto(opcao)) },
                    onClick = {
                        aoEscolher(opcao)
                        aberto = false
                    }
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DialogoData(inicial: Long?, aoEscolher: (Long) -> Unit, aoFechar: () -> Unit) {
    val estado = rememberDatePickerState(
        initialSelectedDateMillis = Formatos.epochDayParaMillisUtc(inicial ?: Formatos.hoje())
    )
    DatePickerDialog(
        onDismissRequest = aoFechar,
        confirmButton = {
            TextButton(onClick = {
                estado.selectedDateMillis?.let { aoEscolher(Formatos.millisUtcParaEpochDay(it)) }
                aoFechar()
            }) { Text("OK") }
        },
        dismissButton = { TextButton(onClick = aoFechar) { Text("Cancelar") } }
    ) {
        DatePicker(state = estado)
    }
}

@Composable
fun CampoData(rotulo: String, dia: Long?, aoMudar: (Long?) -> Unit, modifier: Modifier = Modifier) {
    var aberto by remember { mutableStateOf(false) }
    Box(modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = dia?.let { Formatos.dia(it) + " · " + pt.carteira.core.Agenda.relativo(it, Formatos.hoje()) } ?: "",
            onValueChange = {},
            readOnly = true,
            label = { Text(rotulo) },
            placeholder = { Text("Sem data marcada") },
            leadingIcon = { Icon(Icons.Filled.Event, contentDescription = null) },
            trailingIcon = if (dia != null) {
                { IconButton(onClick = { aoMudar(null) }) { Icon(Icons.Filled.Clear, contentDescription = "Tirar data") } }
            } else null,
            modifier = Modifier.fillMaxWidth()
        )
        // camada clicável por cima (o campo é só de leitura), deixando o botão de limpar livre
        Box(
            Modifier
                .matchParentSize()
                .padding(end = if (dia != null) 56.dp else 0.dp)
                .clickable { aberto = true }
        )
    }
    if (aberto) DialogoData(dia, aoEscolher = { aoMudar(it) }, aoFechar = { aberto = false })
}

@Composable
fun Confirmar(titulo: String, texto: String, botao: String, aoConfirmar: () -> Unit, aoFechar: () -> Unit) {
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text(titulo) },
        text = { Text(texto) },
        confirmButton = {
            TextButton(onClick = { aoConfirmar(); aoFechar() }) {
                Text(botao, color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = aoFechar) { Text("Cancelar") } }
    )
}

@Composable
fun TituloSecaoLista(texto: String, modifier: Modifier = Modifier) {
    Text(
        texto,
        modifier = modifier.padding(start = 4.dp, top = 8.dp, bottom = 4.dp),
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        fontWeight = FontWeight.SemiBold,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}
