package pt.carteira.data

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import kotlinx.serialization.Serializable

@Serializable
enum class TipoCliente(val rotulo: String) {
    COMPRADOR("Comprador"),
    VENDEDOR("Vendedor"),
    ARRENDATARIO("Arrendatário"),
    SENHORIO("Senhorio"),
    INVESTIDOR("Investidor");

    /** Clientes que andam a PROCURAR casa (para cruzar com os imóveis). */
    val procura: Boolean get() = this == COMPRADOR || this == ARRENDATARIO || this == INVESTIDOR

    /** Clientes que TÊM um imóvel para vender ou arrendar. */
    val proprietario: Boolean get() = this == VENDEDOR || this == SENHORIO
}

@Serializable
enum class EstadoCliente(val rotulo: String) {
    LEAD("Novo contacto"),
    CONTACTADO("Contactado"),
    VISITAS("Em visitas"),
    NEGOCIACAO("Em negociação"),
    FECHADO("Negócio fechado"),
    PERDIDO("Perdido");

    val ativo: Boolean get() = this != FECHADO && this != PERDIDO
}

@Serializable
enum class OrigemCliente(val rotulo: String) {
    INDICACAO("Indicação / referência"),
    PORTAL("Portal imobiliário"),
    REDES_SOCIAIS("Redes sociais"),
    SITE("Site / e-mail"),
    PLACA("Placa / montra"),
    TELEFONE("Chamada direta"),
    ANTIGO_CLIENTE("Antigo cliente"),
    OUTRA("Outra")
}

@Serializable
enum class TipoImovel(val rotulo: String) {
    APARTAMENTO("Apartamento"),
    MORADIA("Moradia"),
    TERRENO("Terreno"),
    LOJA("Loja"),
    ESCRITORIO("Escritório"),
    ARMAZEM("Armazém"),
    QUINTA("Quinta / herdade"),
    GARAGEM("Garagem"),
    PREDIO("Prédio"),
    OUTRO("Outro")
}

@Serializable
enum class Negocio(val rotulo: String) {
    VENDA("Venda"),
    ARRENDAMENTO("Arrendamento")
}

@Serializable
enum class EstadoImovel(val rotulo: String) {
    DISPONIVEL("Disponível"),
    RESERVADO("Reservado"),
    VENDIDO("Vendido"),
    ARRENDADO("Arrendado"),
    RETIRADO("Retirado");

    val ativo: Boolean get() = this == DISPONIVEL || this == RESERVADO
}

@Serializable
enum class Financiamento(val rotulo: String) {
    NAO_INDICADO("Não indicado"),
    PRE_APROVADO("Crédito pré-aprovado"),
    A_TRATAR("Crédito em análise"),
    PRECISA("Vai precisar de crédito"),
    PRONTO_PAGAMENTO("Pronto pagamento")
}

@Serializable
enum class TipoInteracao(val rotulo: String) {
    CHAMADA("Chamada"),
    MENSAGEM("Mensagem"),
    EMAIL("E-mail"),
    VISITA("Visita"),
    REUNIAO("Reunião"),
    PROPOSTA("Proposta"),
    NOTA("Nota")
}

val TIPOLOGIAS = listOf("T0", "T1", "T2", "T3", "T4", "T5", "T6+")

@Serializable
@Entity(tableName = "clientes", indices = [Index("nome"), Index("estado")])
data class Cliente(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val nome: String = "",
    val telefone: String = "",
    val telefoneAlt: String = "",
    val email: String = "",
    val nif: String = "",
    val morada: String = "",
    val localidade: String = "",
    val profissao: String = "",
    val tipo: TipoCliente = TipoCliente.COMPRADOR,
    val estado: EstadoCliente = EstadoCliente.LEAD,
    val origem: OrigemCliente = OrigemCliente.OUTRA,
    // O que procura (compradores, arrendatários, investidores)
    val tipoImovel: TipoImovel? = null,
    val tipologia: String = "",
    val zonas: String = "",
    val orcamentoMin: Long? = null,
    val orcamentoMax: Long? = null,
    val financiamento: Financiamento = Financiamento.NAO_INDICADO,
    // Notas
    val descricao: String = "",
    val favorito: Boolean = false,
    /** Dia (LocalDate.toEpochDay) do próximo contacto combinado. */
    val proximoContacto: Long? = null,
    val criadoEm: Long = System.currentTimeMillis(),
    val atualizadoEm: Long = System.currentTimeMillis()
)

@Serializable
@Entity(
    tableName = "imoveis",
    foreignKeys = [
        ForeignKey(
            entity = Cliente::class,
            parentColumns = ["id"],
            childColumns = ["proprietarioId"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [Index("proprietarioId"), Index("estado")]
)
data class Imovel(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val referencia: String = "",
    val titulo: String = "",
    val tipo: TipoImovel = TipoImovel.APARTAMENTO,
    val negocio: Negocio = Negocio.VENDA,
    val estado: EstadoImovel = EstadoImovel.DISPONIVEL,
    val tipologia: String = "",
    val preco: Long? = null,
    val areaUtil: Int? = null,
    val areaTerreno: Int? = null,
    val casasBanho: Int? = null,
    val anoConstrucao: Int? = null,
    val certificadoEnergetico: String = "",
    val localidade: String = "",
    val zona: String = "",
    val morada: String = "",
    val descricao: String = "",
    val proprietarioId: Long? = null,
    val criadoEm: Long = System.currentTimeMillis(),
    val atualizadoEm: Long = System.currentTimeMillis()
)

@Serializable
@Entity(
    tableName = "interacoes",
    foreignKeys = [
        ForeignKey(
            entity = Cliente::class,
            parentColumns = ["id"],
            childColumns = ["clienteId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("clienteId"), Index("data")]
)
data class Interacao(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val clienteId: Long,
    val tipo: TipoInteracao = TipoInteracao.NOTA,
    /** Momento (epoch millis). */
    val data: Long = System.currentTimeMillis(),
    val texto: String = ""
)
