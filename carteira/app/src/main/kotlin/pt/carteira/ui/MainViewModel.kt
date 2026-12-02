package pt.carteira.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import pt.carteira.CarteiraApp
import pt.carteira.core.Correspondencia
import pt.carteira.core.Texto
import pt.carteira.data.Aparencia
import pt.carteira.data.Cliente
import pt.carteira.data.EstadoCliente
import pt.carteira.data.EstadoImovel
import pt.carteira.data.Imovel
import pt.carteira.data.Interacao
import pt.carteira.data.Negocio
import pt.carteira.data.TipoCliente
import pt.carteira.data.TipoImovel

/** Um imóvel (ou cliente) com a pontuação de compatibilidade. */
data class Par<T>(val item: T, val resultado: Correspondencia.Resultado)

data class FiltrosClientes(
    val pesquisa: String = "",
    val estado: EstadoCliente? = null,
    val tipo: TipoCliente? = null,
    val soFavoritos: Boolean = false
) {
    val ativos: Boolean get() = estado != null || tipo != null || soFavoritos
}

data class FiltrosImoveis(
    val pesquisa: String = "",
    val negocio: Negocio? = null,
    val estado: EstadoImovel? = null,
    val tipo: TipoImovel? = null
)

class MainViewModel(app: Application) : AndroidViewModel(app) {

    val repo = (app as CarteiraApp).repositorio
    private val preferencias = (app as CarteiraApp).preferencias

    /** Nome, cor e modo claro/escuro escolhidos por ela. */
    val aparencia: StateFlow<Aparencia> = preferencias.aparencia
    fun mudarAparencia(a: Aparencia) = preferencias.guardar(a)

    private val _mensagem = MutableStateFlow<String?>(null)
    val mensagem: StateFlow<String?> = _mensagem.asStateFlow()
    fun avisar(texto: String) { _mensagem.value = texto }
    fun mensagemMostrada() { _mensagem.value = null }

    // ------------------------------------------------------------- dados base
    /** null = ainda a carregar (evita mostrar "sem clientes" no arranque). */
    val clientes: StateFlow<List<Cliente>?> = repo.clientes
        .map { lista -> lista.sortedWith(compareBy(Texto.ordemAlfabetica) { it.nome }) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    val imoveis: StateFlow<List<Imovel>?> = repo.imoveis
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    val interacoesRecentes: StateFlow<List<Interacao>> = repo.interacoesRecentes(8)
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    // ------------------------------------------------------------- clientes
    private val _filtrosClientes = MutableStateFlow(FiltrosClientes())
    val filtrosClientes: StateFlow<FiltrosClientes> = _filtrosClientes.asStateFlow()
    fun filtrarClientes(f: FiltrosClientes) { _filtrosClientes.value = f }

    val clientesFiltrados: StateFlow<List<Cliente>?> = combine(clientes, _filtrosClientes) { lista, f ->
        lista?.filter { c ->
            (f.estado == null || c.estado == f.estado) &&
                (f.tipo == null || c.tipo == f.tipo) &&
                (!f.soFavoritos || c.favorito) &&
                Texto.corresponde(
                    f.pesquisa, c.nome, c.telefone, c.telefoneAlt, c.email, c.localidade,
                    c.zonas, c.descricao, c.nif, c.profissao, c.tipologia
                )
        }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    fun cliente(id: Long): Flow<Cliente?> = repo.cliente(id)
    fun interacoesDe(id: Long): Flow<List<Interacao>> = repo.interacoesDe(id)
    suspend fun obterCliente(id: Long) = repo.obterCliente(id)
    suspend fun duplicado(telefone: String, ignorarId: Long) = repo.duplicadoPorTelefone(telefone, ignorarId)

    fun guardarCliente(cliente: Cliente, depois: (Long) -> Unit = {}) = viewModelScope.launch {
        val id = repo.guardar(cliente.copy(nome = cliente.nome.trim()))
        depois(id)
    }

    fun apagarCliente(cliente: Cliente) = viewModelScope.launch {
        repo.apagar(cliente)
        avisar("${cliente.nome} apagado.")
    }

    fun alternarFavorito(cliente: Cliente) = viewModelScope.launch {
        repo.guardar(cliente.copy(favorito = !cliente.favorito))
    }

    fun mudarEstado(cliente: Cliente, estado: EstadoCliente) = viewModelScope.launch {
        repo.guardar(cliente.copy(estado = estado))
    }

    fun marcarContacto(cliente: Cliente, dia: Long?) = viewModelScope.launch {
        repo.guardar(cliente.copy(proximoContacto = dia))
    }

    fun registarInteracao(interacao: Interacao, proximo: Long?, alterarProximo: Boolean) = viewModelScope.launch {
        repo.guardar(interacao)
        if (alterarProximo) {
            repo.obterCliente(interacao.clienteId)?.let { repo.guardar(it.copy(proximoContacto = proximo)) }
        }
    }

    fun apagarInteracao(interacao: Interacao) = viewModelScope.launch { repo.apagar(interacao) }

    // ------------------------------------------------------------- imóveis
    private val _filtrosImoveis = MutableStateFlow(FiltrosImoveis())
    val filtrosImoveis: StateFlow<FiltrosImoveis> = _filtrosImoveis.asStateFlow()
    fun filtrarImoveis(f: FiltrosImoveis) { _filtrosImoveis.value = f }

    val imoveisFiltrados: StateFlow<List<Imovel>?> = combine(imoveis, _filtrosImoveis) { lista, f ->
        lista?.filter { i ->
            (f.negocio == null || i.negocio == f.negocio) &&
                (f.estado == null || i.estado == f.estado) &&
                (f.tipo == null || i.tipo == f.tipo) &&
                Texto.corresponde(f.pesquisa, i.referencia, i.titulo, i.localidade, i.zona, i.morada, i.tipologia, i.descricao, i.tipo.rotulo)
        }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    fun imovel(id: Long): Flow<Imovel?> = repo.imovel(id)
    suspend fun obterImovel(id: Long) = repo.obterImovel(id)

    fun guardarImovel(imovel: Imovel, depois: (Long) -> Unit = {}) = viewModelScope.launch {
        depois(repo.guardar(imovel))
    }

    fun apagarImovel(imovel: Imovel) = viewModelScope.launch {
        repo.apagar(imovel)
        avisar("Imóvel apagado.")
    }

    fun mudarEstadoImovel(imovel: Imovel, estado: EstadoImovel) = viewModelScope.launch {
        repo.guardar(imovel.copy(estado = estado))
    }

    // ------------------------------------------------------------- cruzamentos
    private fun procuraDe(c: Cliente) = Correspondencia.Procura(
        negocio = when (c.tipo) {
            TipoCliente.COMPRADOR -> Negocio.VENDA.name
            TipoCliente.ARRENDATARIO -> Negocio.ARRENDAMENTO.name
            else -> null
        },
        tipoImovel = c.tipoImovel?.name,
        tipologia = c.tipologia,
        orcamentoMin = c.orcamentoMin,
        orcamentoMax = c.orcamentoMax,
        zonas = c.zonas
    )

    private fun ofertaDe(i: Imovel) = Correspondencia.Oferta(
        negocio = i.negocio.name,
        tipoImovel = i.tipo.name,
        tipologia = i.tipologia,
        preco = i.preco,
        localidade = i.localidade,
        zona = i.zona
    )

    /** Imóveis ativos que servem ao cliente, do mais para o menos compatível. */
    fun imoveisCompativeis(cliente: Cliente, imoveis: List<Imovel>): List<Par<Imovel>> {
        if (!cliente.tipo.procura) return emptyList()
        val procura = procuraDe(cliente)
        return imoveis.asSequence()
            .filter { it.estado.ativo && it.proprietarioId != cliente.id }
            .map { Par(it, Correspondencia.avaliar(procura, ofertaDe(it))) }
            .filter { it.resultado.compativel }
            .sortedByDescending { it.resultado.pontos }
            .toList()
    }

    /** Clientes ativos à procura que encaixam neste imóvel. */
    fun clientesCompativeis(imovel: Imovel, clientes: List<Cliente>): List<Par<Cliente>> {
        val oferta = ofertaDe(imovel)
        return clientes.asSequence()
            .filter { it.tipo.procura && it.estado.ativo && it.id != imovel.proprietarioId }
            .map { Par(it, Correspondencia.avaliar(procuraDe(it), oferta)) }
            .filter { it.resultado.compativel }
            .sortedByDescending { it.resultado.pontos }
            .toList()
    }

    // ------------------------------------------------------------- ficheiros
    private val contexto get() = getApplication<Application>()

    private suspend fun escrever(uri: Uri, texto: String) = withContext(Dispatchers.IO) {
        contexto.contentResolver.openOutputStream(uri, "wt")?.use { it.write(texto.toByteArray(Charsets.UTF_8)) }
            ?: error("Não foi possível abrir o ficheiro.")
    }

    fun exportarCopia(uri: Uri) = viewModelScope.launch {
        runCatching { escrever(uri, repo.exportarJson()) }
            .onSuccess { avisar("Cópia de segurança guardada.") }
            .onFailure { avisar("Erro ao guardar: ${it.message}") }
    }

    fun restaurarCopia(uri: Uri) = viewModelScope.launch {
        runCatching {
            val texto = withContext(Dispatchers.IO) {
                contexto.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
            } ?: error("Não foi possível ler o ficheiro.")
            repo.restaurarJson(texto)
        }.onSuccess { avisar("Restaurado: ${it.clientes.size} clientes, ${it.imoveis.size} imóveis.") }
            .onFailure { avisar("Cópia inválida: ${it.message}") }
    }

    fun exportarClientesCsv(uri: Uri) = viewModelScope.launch {
        runCatching { escrever(uri, repo.exportarClientesCsv()) }
            .onSuccess { avisar("Clientes exportados para Excel.") }
            .onFailure { avisar("Erro ao exportar: ${it.message}") }
    }

    fun exportarImoveisCsv(uri: Uri) = viewModelScope.launch {
        runCatching { escrever(uri, repo.exportarImoveisCsv()) }
            .onSuccess { avisar("Imóveis exportados para Excel.") }
            .onFailure { avisar("Erro ao exportar: ${it.message}") }
    }
}
