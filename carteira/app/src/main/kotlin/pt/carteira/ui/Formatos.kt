package pt.carteira.ui

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

object Formatos {
    private val pt = Locale("pt", "PT")
    private val dataCurta = DateTimeFormatter.ofPattern("d MMM yyyy", pt)
    private val dataHora = DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", pt)
    private val diaSemana = DateTimeFormatter.ofPattern("EEEE, d 'de' MMMM", pt)

    fun hoje(): Long = LocalDate.now().toEpochDay()

    fun dia(epochDay: Long): String = LocalDate.ofEpochDay(epochDay).format(dataCurta)

    fun momento(millis: Long): String =
        Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).format(dataHora)

    fun diaDe(millis: Long): String =
        Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalDate().format(dataCurta)

    fun hojePorExtenso(): String = LocalDate.now().format(diaSemana).replaceFirstChar { it.uppercase() }

    /** DatePicker do Material trabalha em millis UTC à meia-noite. */
    fun epochDayParaMillisUtc(epochDay: Long): Long = epochDay * 86_400_000L
    fun millisUtcParaEpochDay(millis: Long): Long = Math.floorDiv(millis, 86_400_000L)
}
