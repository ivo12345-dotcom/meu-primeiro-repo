package pt.carteira.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import pt.carteira.core.Telefone

/** Abre as apps do telemóvel (marcador, SMS, WhatsApp, e-mail, mapas). */
object Acoes {

    private fun abrir(context: Context, intent: Intent, erro: String) {
        try {
            context.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(context, erro, Toast.LENGTH_SHORT).show()
        }
    }

    fun ligar(context: Context, telefone: String) =
        abrir(context, Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Telefone.limpar(telefone))), "Não há app de telefone.")

    fun sms(context: Context, telefone: String) =
        abrir(context, Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Telefone.limpar(telefone))), "Não há app de mensagens.")

    fun whatsapp(context: Context, telefone: String, mensagem: String = "") {
        val numero = Telefone.internacional(telefone)
        if (numero == null) {
            Toast.makeText(context, "Número inválido para WhatsApp.", Toast.LENGTH_SHORT).show()
            return
        }
        val url = "https://wa.me/$numero" + if (mensagem.isNotBlank()) "?text=" + Uri.encode(mensagem) else ""
        abrir(context, Intent(Intent.ACTION_VIEW, Uri.parse(url)), "Não foi possível abrir o WhatsApp.")
    }

    fun email(context: Context, endereco: String, assunto: String = "") {
        val uri = Uri.parse("mailto:" + Uri.encode(endereco.trim()) + if (assunto.isNotBlank()) "?subject=" + Uri.encode(assunto) else "")
        abrir(context, Intent(Intent.ACTION_SENDTO, uri), "Não há app de e-mail.")
    }

    fun mapa(context: Context, morada: String) =
        abrir(context, Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(morada))), "Não há app de mapas.")

    fun partilhar(context: Context, titulo: String, texto: String) {
        val envio = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, titulo)
            putExtra(Intent.EXTRA_TEXT, texto)
        }
        abrir(context, Intent.createChooser(envio, titulo), "Não foi possível partilhar.")
    }
}
