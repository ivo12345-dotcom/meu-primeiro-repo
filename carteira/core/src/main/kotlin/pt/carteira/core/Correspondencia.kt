package pt.carteira.core

/**
 * Cruza o que um cliente procura com um imovel em carteira e da uma pontuacao 0-100.
 * Os tipos (APARTAMENTO, VENDA, ...) chegam como texto para o nucleo nao depender da app.
 */
object Correspondencia {

    data class Procura(
        val negocio: String?,        // VENDA / ARRENDAMENTO / null = qualquer
        val tipoImovel: String?,     // null = qualquer
        val tipologia: String?,      // "T2", "T3", "T5+" ou vazio
        val orcamentoMin: Long?,
        val orcamentoMax: Long?,
        val zonas: String            // "Lisboa, Oeiras; Cascais"
    )

    data class Oferta(
        val negocio: String,
        val tipoImovel: String,
        val tipologia: String?,
        val preco: Long?,
        val localidade: String,
        val zona: String
    )

    data class Resultado(val pontos: Int, val motivos: List<String>, val alertas: List<String>, val compativel: Boolean)

    /** "T3" -> 3, "t5+" -> 5, "V4" (moradias) -> 4, outro -> null. */
    fun quartos(tipologia: String?): Int? {
        val t = tipologia?.trim()?.uppercase() ?: return null
        if (t.length < 2 || (t[0] != 'T' && t[0] != 'V')) return null
        return t.drop(1).takeWhile { it.isDigit() }.toIntOrNull()
    }

    fun zonas(texto: String): List<String> =
        texto.split(',', ';', '/', '\n').map { Texto.normalizar(it) }.filter { it.length >= 2 }

    fun avaliar(procura: Procura, oferta: Oferta): Resultado {
        val motivos = mutableListOf<String>()
        val alertas = mutableListOf<String>()
        var pontos = 0
        var excluido = false

        // Negocio (compra vs arrendamento) tem de bater certo
        if (procura.negocio != null && procura.negocio != oferta.negocio) excluido = true

        // Tipo de imovel
        when {
            procura.tipoImovel == null -> pontos += 15
            procura.tipoImovel == oferta.tipoImovel -> { pontos += 25; motivos += "Tipo de imóvel certo" }
            else -> excluido = true
        }

        // Preco vs orcamento
        val preco = oferta.preco
        val max = procura.orcamentoMax
        val min = procura.orcamentoMin
        when {
            preco == null || (max == null && min == null) -> pontos += 15
            max != null && preco > max -> {
                if (preco <= max + max / 10) {
                    pontos += 10
                    alertas += "Até 10% acima do orçamento"
                } else excluido = true
            }
            min != null && preco < min -> { pontos += 20; motivos += "Abaixo do orçamento" }
            else -> { pontos += 30; motivos += "Dentro do orçamento" }
        }

        // Tipologia: igual vale mais; maior ainda serve; menor nao serve
        val qProcura = quartos(procura.tipologia)
        val qOferta = quartos(oferta.tipologia)
        val procuraMaisQue = procura.tipologia?.trim()?.endsWith("+") == true
        when {
            qProcura == null || qOferta == null -> pontos += 10
            qOferta == qProcura || (procuraMaisQue && qOferta > qProcura) -> { pontos += 20; motivos += "Tipologia ${oferta.tipologia}" }
            qOferta > qProcura -> { pontos += 12; motivos += "Tipologia maior (${oferta.tipologia})" }
            else -> { alertas += "Tipologia menor do que a pedida"; pontos -= 10 }
        }

        // Zonas pretendidas
        val pretendidas = zonas(procura.zonas)
        if (pretendidas.isEmpty()) {
            pontos += 10
        } else {
            val local = Texto.normalizar(oferta.localidade + " " + oferta.zona)
            val acerto = pretendidas.firstOrNull { local.contains(it) }
            if (acerto != null) {
                pontos += 25
                motivos += "Na zona pretendida"
            } else {
                alertas += "Fora das zonas pretendidas"
            }
        }

        val final = if (excluido) 0 else pontos.coerceIn(0, 100)
        return Resultado(final, motivos, alertas, compativel = !excluido && final >= 50)
    }
}
