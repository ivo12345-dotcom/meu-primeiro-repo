package pt.carteira.core

/**
 * CSV pronto a abrir no Excel em Portugal: separador ";" e marca UTF-8 (BOM)
 * para os acentos aparecerem bem.
 */
object Csv {
    const val SEPARADOR = ';'

    fun campo(valor: String?): String {
        val v = valor ?: ""
        val precisaAspas = v.any { it == SEPARADOR || it == '"' || it == '\n' || it == '\r' } ||
            v.startsWith(" ") || v.endsWith(" ")
        return if (precisaAspas) "\"" + v.replace("\"", "\"\"") + "\"" else v
    }

    fun linha(campos: List<String?>): String = campos.joinToString(SEPARADOR.toString()) { campo(it) }

    fun documento(cabecalho: List<String>, linhas: List<List<String?>>): String = buildString {
        append('﻿')
        append(linha(cabecalho)).append("\r\n")
        linhas.forEach { append(linha(it)).append("\r\n") }
    }
}
