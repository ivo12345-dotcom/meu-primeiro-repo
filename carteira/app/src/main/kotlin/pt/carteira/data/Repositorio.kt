package pt.carteira.data

import androidx.room.withTransaction
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import pt.carteira.core.Csv
import pt.carteira.core.Telefone
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Cópia de segurança completa (JSON). */
@Serializable
data class CopiaSeguranca(
    val formato: String = "carteira-imobiliaria",
    val versao: Int = 1,
    val criadaEm: Long = System.currentTimeMillis(),
    val clientes: List<Cliente> = emptyList(),
    val imoveis: List<Imovel> = emptyList(),
    val interacoes: List<Interacao> = emptyList()
)

class Repositorio(private val bd: BaseDados) {

    private val clientesDao = bd.clientes()
    private val imoveisDao = bd.imoveis()
    private val interacoesDao = bd.interacoes()

    val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = true
    }

    // ---- Clientes
    val clientes: Flow<List<Cliente>> = clientesDao.observarTodos()
    fun cliente(id: Long): Flow<Cliente?> = clientesDao.observar(id)
    suspend fun obterCliente(id: Long): Cliente? = clientesDao.obter(id)
    suspend fun pendentesAte(dia: Long): List<Cliente> = clientesDao.pendentesAte(dia)

    /** Guarda (novo ou existente) e devolve o id. */
    suspend fun guardar(cliente: Cliente): Long {
        val agora = System.currentTimeMillis()
        return if (cliente.id == 0L) {
            clientesDao.inserir(cliente.copy(criadoEm = agora, atualizadoEm = agora))
        } else {
            clientesDao.atualizar(cliente.copy(atualizadoEm = agora))
            cliente.id
        }
    }

    suspend fun apagar(cliente: Cliente) = clientesDao.apagar(cliente)

    /** Outro cliente já com este telefone? (para avisar de duplicados) */
    suspend fun duplicadoPorTelefone(telefone: String, ignorarId: Long): Cliente? {
        if (telefone.isBlank()) return null
        return clientesDao.todos().firstOrNull { c ->
            c.id != ignorarId && (Telefone.mesmoNumero(c.telefone, telefone) || Telefone.mesmoNumero(c.telefoneAlt, telefone))
        }
    }

    // ---- Imóveis
    val imoveis: Flow<List<Imovel>> = imoveisDao.observarTodos()
    fun imovel(id: Long): Flow<Imovel?> = imoveisDao.observar(id)
    suspend fun obterImovel(id: Long): Imovel? = imoveisDao.obter(id)

    suspend fun guardar(imovel: Imovel): Long {
        val agora = System.currentTimeMillis()
        return if (imovel.id == 0L) {
            imoveisDao.inserir(imovel.copy(criadoEm = agora, atualizadoEm = agora))
        } else {
            imoveisDao.atualizar(imovel.copy(atualizadoEm = agora))
            imovel.id
        }
    }

    suspend fun apagar(imovel: Imovel) = imoveisDao.apagar(imovel)

    // ---- Interações
    fun interacoesDe(clienteId: Long): Flow<List<Interacao>> = interacoesDao.observarDoCliente(clienteId)
    fun interacoesRecentes(limite: Int): Flow<List<Interacao>> = interacoesDao.observarRecentes(limite)
    suspend fun guardar(interacao: Interacao): Long = interacoesDao.inserir(interacao)
    suspend fun apagar(interacao: Interacao) = interacoesDao.apagar(interacao)

    // ---- Cópia de segurança
    suspend fun exportarJson(): String {
        val copia = CopiaSeguranca(
            clientes = clientesDao.todos(),
            imoveis = imoveisDao.todos(),
            interacoes = interacoesDao.todas()
        )
        return json.encodeToString(copia)
    }

    /** Substitui TODOS os dados pelos da cópia. Devolve a cópia lida. */
    suspend fun restaurarJson(texto: String): CopiaSeguranca {
        val copia = json.decodeFromString<CopiaSeguranca>(texto)
        require(copia.formato == "carteira-imobiliaria") { "Este ficheiro não é uma cópia da Carteira." }
        bd.withTransaction {
            interacoesDao.apagarTodas()
            imoveisDao.apagarTodos()
            clientesDao.apagarTodos()
            clientesDao.inserirTodos(copia.clientes)
            imoveisDao.inserirTodos(copia.imoveis)
            interacoesDao.inserirTodas(copia.interacoes)
        }
        return copia
    }

    // ---- Exportação para Excel
    private val dataFmt = DateTimeFormatter.ofPattern("dd/MM/yyyy")
    private fun dia(epochDay: Long?) = epochDay?.let { LocalDate.ofEpochDay(it).format(dataFmt) } ?: ""
    private fun instante(millis: Long) = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalDate().format(dataFmt)

    suspend fun exportarClientesCsv(): String {
        val cabecalho = listOf(
            "Nome", "Telefone", "Telefone alternativo", "E-mail", "NIF", "Morada", "Localidade", "Profissão",
            "Tipo", "Estado", "Origem", "Procura (tipo)", "Tipologia", "Zonas", "Orçamento mín.", "Orçamento máx.",
            "Financiamento", "Próximo contacto", "Favorito", "Descrição", "Criado em"
        )
        val linhas = clientesDao.todos().sortedBy { it.nome.lowercase() }.map { c ->
            listOf(
                c.nome, c.telefone, c.telefoneAlt, c.email, c.nif, c.morada, c.localidade, c.profissao,
                c.tipo.rotulo, c.estado.rotulo, c.origem.rotulo, c.tipoImovel?.rotulo ?: "", c.tipologia, c.zonas,
                c.orcamentoMin?.toString() ?: "", c.orcamentoMax?.toString() ?: "", c.financiamento.rotulo,
                dia(c.proximoContacto), if (c.favorito) "Sim" else "", c.descricao, instante(c.criadoEm)
            )
        }
        return Csv.documento(cabecalho, linhas)
    }

    suspend fun exportarImoveisCsv(): String {
        val nomes = clientesDao.todos().associate { it.id to it.nome }
        val cabecalho = listOf(
            "Referência", "Título", "Tipo", "Negócio", "Estado", "Tipologia", "Preço", "Área útil (m²)",
            "Área terreno (m²)", "WC", "Ano", "Certificado energético", "Localidade", "Zona", "Morada",
            "Proprietário", "Descrição"
        )
        val linhas = imoveisDao.todos().map { i ->
            listOf(
                i.referencia, i.titulo, i.tipo.rotulo, i.negocio.rotulo, i.estado.rotulo, i.tipologia,
                i.preco?.toString() ?: "", i.areaUtil?.toString() ?: "", i.areaTerreno?.toString() ?: "",
                i.casasBanho?.toString() ?: "", i.anoConstrucao?.toString() ?: "", i.certificadoEnergetico,
                i.localidade, i.zona, i.morada, i.proprietarioId?.let { nomes[it] } ?: "", i.descricao
            )
        }
        return Csv.documento(cabecalho, linhas)
    }
}
