package pt.carteira

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import pt.carteira.data.BaseDados
import pt.carteira.data.Repositorio
import pt.carteira.lembretes.Lembretes

class CarteiraApp : Application() {

    val repositorio: Repositorio by lazy { Repositorio(BaseDados.criar(this)) }

    override fun onCreate() {
        super.onCreate()
        val canal = NotificationChannel(
            Lembretes.CANAL,
            "Lembretes de contactos",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply { description = "Aviso diário dos clientes a contactar." }
        getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
        Lembretes.agendarDiario(this)
    }
}
