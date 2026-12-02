package pt.carteira.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class Paleta(val rotulo: String) {
    ROSE("Rosé"),
    LAVANDA("Lavanda"),
    SALVIA("Verde sálvia"),
    PETROLEO("Azul petróleo"),
    TERRACOTA("Terracota")
}

enum class ModoEcra(val rotulo: String) {
    SISTEMA("Automático"),
    CLARO("Claro"),
    ESCURO("Escuro")
}

data class Aparencia(
    val nome: String = "",
    val paleta: Paleta = Paleta.ROSE,
    val modo: ModoEcra = ModoEcra.SISTEMA
)

/** Gostos pessoais (nome para a saudação, cor e modo do ecrã). */
class Preferencias(context: Context) {
    private val prefs = context.getSharedPreferences("preferencias", Context.MODE_PRIVATE)

    private val _aparencia = MutableStateFlow(ler())
    val aparencia: StateFlow<Aparencia> = _aparencia.asStateFlow()

    private fun ler() = Aparencia(
        nome = prefs.getString("nome", "") ?: "",
        paleta = runCatching { Paleta.valueOf(prefs.getString("paleta", null) ?: "") }.getOrDefault(Paleta.ROSE),
        modo = runCatching { ModoEcra.valueOf(prefs.getString("modo", null) ?: "") }.getOrDefault(ModoEcra.SISTEMA)
    )

    fun guardar(a: Aparencia) {
        prefs.edit()
            .putString("nome", a.nome)
            .putString("paleta", a.paleta.name)
            .putString("modo", a.modo.name)
            .apply()
        _aparencia.value = a
    }
}
