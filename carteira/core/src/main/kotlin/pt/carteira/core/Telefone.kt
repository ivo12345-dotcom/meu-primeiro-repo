package pt.carteira.core

/** Telefones portugueses (e estrangeiros com indicativo). */
object Telefone {

    /** So digitos, mantendo um "+" inicial se existir. */
    fun limpar(telefone: String): String {
        val t = telefone.trim()
        val digitos = t.filter { it.isDigit() }
        return if (t.startsWith("+")) "+$digitos" else digitos
    }

    /**
     * Numero no formato internacional sem "+" (o que o WhatsApp pede em wa.me).
     * "912 345 678" -> "351912345678"; "+44 7700 900123" -> "447700900123".
     * Devolve null se nao parecer um telefone.
     */
    fun internacional(telefone: String, indicativo: String = "351"): String? {
        val t = telefone.trim()
        var digitos = t.filter { it.isDigit() }
        if (digitos.length < 6) return null
        digitos = when {
            t.startsWith("+") -> digitos
            digitos.startsWith("00") -> digitos.drop(2)
            digitos.length == 9 -> indicativo + digitos
            else -> digitos
        }
        return digitos.takeIf { it.length in 8..15 }
    }

    /** "912345678" -> "912 345 678"; "+351912345678" -> "+351 912 345 678". */
    fun formatar(telefone: String): String {
        val limpo = limpar(telefone)
        if (limpo.isEmpty()) return telefone.trim()
        val nacional = when {
            limpo.startsWith("+351") && limpo.length == 13 -> limpo.drop(4)
            limpo.startsWith("00351") && limpo.length == 14 -> limpo.drop(5)
            limpo.length == 9 && !limpo.startsWith("+") -> limpo
            else -> return telefone.trim()
        }
        val grupos = "${nacional.substring(0, 3)} ${nacional.substring(3, 6)} ${nacional.substring(6)}"
        return if (limpo.length == 9) grupos else "+351 $grupos"
    }

    /** Dois telefones sao o mesmo numero? (ignora espacos e o +351). */
    fun mesmoNumero(a: String, b: String): Boolean {
        val ia = internacional(a) ?: return false
        val ib = internacional(b) ?: return false
        return ia == ib
    }
}
