package pt.carteira.core

/** Valores em euros inteiros (precos e orcamentos imobiliarios nao precisam de centimos). */
object Moeda {

    /** 250000 -> "250 000 €". */
    fun formatar(valor: Long): String {
        val negativo = valor < 0
        val digitos = kotlin.math.abs(valor).toString()
        val agrupado = digitos.reversed().chunked(3).joinToString(" ").reversed()
        return (if (negativo) "-" else "") + agrupado + " €"
    }

    /** "250 000 €" / "250k" -> "250 mil €"; 1500000 -> "1,5 M€". Para listas compactas. */
    fun compacto(valor: Long): String = when {
        valor >= 1_000_000 -> {
            val milhoes = valor / 100_000 / 10.0
            val texto = if (milhoes % 1.0 == 0.0) milhoes.toLong().toString() else milhoes.toString().replace('.', ',')
            "$texto M€"
        }
        valor >= 1_000 -> "${valor / 1_000} mil €"
        else -> "$valor €"
    }

    /**
     * Le o que o utilizador escrever: "250.000", "250 000 €", "250000", "300k", "1,5M",
     * "1.234,56" (fica 1234). Devolve null se estiver vazio ou nao for um numero.
     */
    fun ler(texto: String): Long? {
        var t = texto.lowercase().replace("€", "").replace("eur", "").filter { !it.isWhitespace() }
        if (t.isEmpty()) return null
        val multiplicador = when {
            t.endsWith("k") -> 1_000L
            t.endsWith("m") -> 1_000_000L
            else -> 1L
        }
        if (multiplicador > 1) {
            t = t.dropLast(1).replace(',', '.')
            val numero = t.toDoubleOrNull() ?: return null
            return Math.round(numero * multiplicador)
        }
        val inteiro = t.substringBefore(',').replace(".", "")
        return inteiro.toLongOrNull()
    }

    /** Intervalo de orcamento legivel: "ate 300 mil €", "a partir de 200 mil €", "200 mil € – 300 mil €". */
    fun intervalo(minimo: Long?, maximo: Long?): String? = when {
        minimo == null && maximo == null -> null
        minimo == null -> "até ${compacto(maximo!!)}"
        maximo == null -> "a partir de ${compacto(minimo)}"
        minimo == maximo -> compacto(minimo)
        else -> "${compacto(minimo)} – ${compacto(maximo)}"
    }
}
