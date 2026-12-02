package pt.carteira.core

/** Validacoes de dados de clientes. */
object Validacao {

    private val email = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]{2,}$")

    fun emailValido(valor: String): Boolean = email.matches(valor.trim())

    private val prefixosNif = setOf("1", "2", "3", "5", "6", "8", "9", "45", "70", "71", "72", "74", "75", "77", "79", "90", "91", "98", "99")

    /**
     * NIF portugues: 9 digitos, prefixo valido e digito de controlo (modulo 11).
     * Aceita espacos e o prefixo "PT".
     */
    fun nifValido(valor: String): Boolean {
        val nif = valor.trim().uppercase().removePrefix("PT").filter { !it.isWhitespace() }
        if (nif.length != 9 || !nif.all { it.isDigit() }) return false
        if (prefixosNif.none { nif.startsWith(it) }) return false
        val soma = (0 until 8).sumOf { i -> (nif[i] - '0') * (9 - i) }
        val resto = soma % 11
        val controlo = if (resto < 2) 0 else 11 - resto
        return controlo == nif[8] - '0'
    }
}
