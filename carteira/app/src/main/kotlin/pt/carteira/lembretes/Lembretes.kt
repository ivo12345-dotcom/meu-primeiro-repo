package pt.carteira.lembretes

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import pt.carteira.CarteiraApp
import pt.carteira.MainActivity
import pt.carteira.R
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.concurrent.TimeUnit

object Lembretes {
    const val CANAL = "lembretes"
    private const val TRABALHO = "lembrete-diario"
    const val FORCAR = "forcar"

    /** Corre todos os dias por volta das 9h. */
    fun agendarDiario(context: Context) {
        val agora = LocalDateTime.now()
        var alvo = agora.toLocalDate().atTime(9, 0)
        if (!alvo.isAfter(agora)) alvo = alvo.plusDays(1)
        val atraso = Duration.between(agora, alvo).toMinutes()
        val pedido = PeriodicWorkRequestBuilder<LembreteWorker>(1, TimeUnit.DAYS)
            .setInitialDelay(atraso, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(TRABALHO, ExistingPeriodicWorkPolicy.KEEP, pedido)
    }

    /** Mostra já o lembrete (botão "Testar" nas definições). */
    fun testarAgora(context: Context) {
        val pedido = OneTimeWorkRequestBuilder<LembreteWorker>()
            .setInputData(workDataOf(FORCAR to true))
            .build()
        WorkManager.getInstance(context).enqueue(pedido)
    }

    fun temPermissao(context: Context): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
}

class LembreteWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    @SuppressLint("MissingPermission")
    override suspend fun doWork(): Result {
        val contexto = applicationContext
        if (!Lembretes.temPermissao(contexto)) return Result.success()

        val repositorio = (contexto as CarteiraApp).repositorio
        val hoje = LocalDate.now().toEpochDay()
        val pendentes = repositorio.pendentesAte(hoje)
        val forcar = inputData.getBoolean(Lembretes.FORCAR, false)
        if (pendentes.isEmpty() && !forcar) return Result.success()

        val atrasados = pendentes.count { (it.proximoContacto ?: hoje) < hoje }
        val titulo = when {
            pendentes.isEmpty() -> "Sem contactos pendentes hoje"
            pendentes.size == 1 -> "1 cliente para contactar"
            else -> "${pendentes.size} clientes para contactar"
        }
        val nomes = pendentes.take(6).joinToString(", ") { it.nome }
        val texto = when {
            pendentes.isEmpty() -> "Está tudo em dia. Bom trabalho!"
            atrasados > 0 -> "$nomes · $atrasados em atraso"
            else -> nomes
        }

        val abrir = PendingIntent.getActivity(
            contexto, 0,
            Intent(contexto, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notificacao = NotificationCompat.Builder(contexto, Lembretes.CANAL)
            .setSmallIcon(R.drawable.ic_notificacao)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(contexto).notify(1001, notificacao)
        return Result.success()
    }
}
