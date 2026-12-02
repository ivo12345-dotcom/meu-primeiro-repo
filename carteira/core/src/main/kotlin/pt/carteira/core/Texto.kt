package pt.carteira.core

import java.text.Collator
import java.text.Normalizer
import java.util.Locale

/** Utilitarios de texto: pesquisa sem acentos, ordem alfabetica portuguesa, iniciais. */
object Texto {

    private val marcas = Regex("\\p{Mn}+")
    private val espacos = Regex("\\s+")

    /** "  Joao CONCEICAO " -> "joao conceicao" (sem acentos, minusculas, espacos simples). */
    fun normalizar(texto: String): String =
        Normalizer.normalize(texto, Normalizer.Form.NFD)
            .replace(marcas, "")
            .lowercase(Locale.ROOT)
            .replace(espacos, " ")
            .trim()

    /**
     * Verdadeiro se TODAS as palavras da consulta aparecem em algum dos campos.
     * "ana lisboa" encontra a Ana que mora em Lisboa. Consulta vazia encontra tudo.
     */
    fun corresponde(consulta: String, vararg campos: String?): Boolean {
        val termos = normalizar(consulta).split(' ').filter { it.isNotEmpty() }
        if (termos.isEmpty()) return true
        val alvo = campos.filterNotNull().joinToString(" ") { normalizar(it) }
        val alvoDigitos = alvo.filter { it.isDigit() }
        return termos.all { termo ->
            alvo.contains(termo) ||
                // permite procurar telefones escritos com ou sem espacos
                (termo.all { it.isDigit() } && termo.length >= 3 && alvoDigitos.contains(termo))
        }
    }

    /** Letra do indice A-Z. Nomes que nao comecam por letra vao para "#". */
    fun letraIndice(nome: String): Char {
        val primeiro = normalizar(nome).firstOrNull() ?: return '#'
        val maiuscula = primeiro.uppercaseChar()
        return if (maiuscula in 'A'..'Z') maiuscula else '#'
    }

    /** "Maria da Conceicao Silva" -> "MS"; "Rui" -> "R". */
    fun iniciais(nome: String): String {
        val ignorar = setOf("da", "de", "do", "das", "dos", "e")
        val partes = nome.trim().split(espacos).filter { it.isNotEmpty() && it.lowercase() !in ignorar }
        return when {
            partes.isEmpty() -> "?"
            partes.size == 1 -> partes[0].take(1).uppercase()
            else -> (partes.first().take(1) + partes.last().take(1)).uppercase()
        }
    }

    /** Comparador alfabetico portugues (acentos nao mudam a ordem, maiusculas tambem nao). */
    val ordemAlfabetica: Comparator<String> = run {
        val collator = Collator.getInstance(Locale("pt", "PT")).apply { strength = Collator.PRIMARY }
        Comparator { a, b ->
            val la = letraIndice(a)
            val lb = letraIndice(b)
            // "#" fica sempre no fim, como nos contactos do telemovel
            when {
                la == '#' && lb != '#' -> 1
                la != '#' && lb == '#' -> -1
                else -> collator.compare(a.trim(), b.trim())
            }
        }
    }
}
