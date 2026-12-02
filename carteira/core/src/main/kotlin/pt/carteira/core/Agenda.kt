package pt.carteira.core

/** Classifica o proximo contacto marcado para um cliente, em dias (epochDay). */
object Agenda {

    enum class Situacao { EM_ATRASO, HOJE, ESTA_SEMANA, MAIS_TARDE, SEM_DATA }

    fun situacao(proximoContacto: Long?, hoje: Long): Situacao = when {
        proximoContacto == null -> Situacao.SEM_DATA
        proximoContacto < hoje -> Situacao.EM_ATRASO
        proximoContacto == hoje -> Situacao.HOJE
        proximoContacto <= hoje + 7 -> Situacao.ESTA_SEMANA
        else -> Situacao.MAIS_TARDE
    }

    /** "Hoje", "Amanhã", "Ontem", "Daqui a 3 dias", "Há 5 dias". */
    fun relativo(dia: Long, hoje: Long): String {
        val diferenca = dia - hoje
        return when {
            diferenca == 0L -> "Hoje"
            diferenca == 1L -> "Amanhã"
            diferenca == -1L -> "Ontem"
            diferenca > 1 -> "Daqui a $diferenca dias"
            else -> "Há ${-diferenca} dias"
        }
    }
}
