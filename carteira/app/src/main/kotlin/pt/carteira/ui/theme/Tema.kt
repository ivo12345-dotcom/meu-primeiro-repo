package pt.carteira.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import pt.carteira.data.ModoEcra
import pt.carteira.data.Paleta

/** Cores base de cada paleta: principal, acento, fundo claro, fundo escuro. */
private data class Base(
    val principal: Color, val principalClaro: Color, val contentor: Color, val contentorEscuro: Color,
    val acento: Color, val acentoClaro: Color, val acentoContentor: Color,
    val fundo: Color, val fundoEscuro: Color
)

private fun base(p: Paleta): Base = when (p) {
    Paleta.ROSE -> Base(
        principal = Color(0xFF9C4058), principalClaro = Color(0xFFFFB1C3),
        contentor = Color(0xFFFFD9E0), contentorEscuro = Color(0xFF7D2941),
        acento = Color(0xFF8A6A3A), acentoClaro = Color(0xFFE8C48F), acentoContentor = Color(0xFFFFE0B5),
        fundo = Color(0xFFFFF8F8), fundoEscuro = Color(0xFF1A1113)
    )
    Paleta.LAVANDA -> Base(
        principal = Color(0xFF6B4FA0), principalClaro = Color(0xFFD3BBFF),
        contentor = Color(0xFFEBDDFF), contentorEscuro = Color(0xFF533786),
        acento = Color(0xFF9A4A6E), acentoClaro = Color(0xFFFFB0CF), acentoContentor = Color(0xFFFFD8E6),
        fundo = Color(0xFFFDF8FF), fundoEscuro = Color(0xFF15121A)
    )
    Paleta.SALVIA -> Base(
        principal = Color(0xFF4A6B53), principalClaro = Color(0xFFB0D1B7),
        contentor = Color(0xFFCCEDD3), contentorEscuro = Color(0xFF33523D),
        acento = Color(0xFF8A6A3A), acentoClaro = Color(0xFFE8C48F), acentoContentor = Color(0xFFFFE0B5),
        fundo = Color(0xFFF7FBF6), fundoEscuro = Color(0xFF111512)
    )
    Paleta.PETROLEO -> Base(
        principal = Color(0xFF1B4F5C), principalClaro = Color(0xFF8DD0E2),
        contentor = Color(0xFFC4E8F2), contentorEscuro = Color(0xFF004E5D),
        acento = Color(0xFF8C6D1F), acentoClaro = Color(0xFFE9C25A), acentoContentor = Color(0xFFFFE08C),
        fundo = Color(0xFFF6F8F9), fundoEscuro = Color(0xFF101415)
    )
    Paleta.TERRACOTA -> Base(
        principal = Color(0xFFA0522D), principalClaro = Color(0xFFFFB693),
        contentor = Color(0xFFFFDBCC), contentorEscuro = Color(0xFF7F3A17),
        acento = Color(0xFF5E6B3A), acentoClaro = Color(0xFFC6D49A), acentoContentor = Color(0xFFE2F0B4),
        fundo = Color(0xFFFFF8F5), fundoEscuro = Color(0xFF1A120E)
    )
}

/** Cor de pré-visualização de cada paleta (para o seletor nas definições). */
fun corDaPaleta(p: Paleta): Color = base(p).principal

private fun claro(b: Base): ColorScheme = lightColorScheme(
    primary = b.principal,
    onPrimary = Color.White,
    primaryContainer = b.contentor,
    onPrimaryContainer = b.contentorEscuro,
    secondary = b.acento,
    onSecondary = Color.White,
    secondaryContainer = b.acentoContentor,
    onSecondaryContainer = Color(0xFF2B1D00),
    background = b.fundo,
    surface = b.fundo,
    surfaceContainerLow = Color.White,
    surfaceContainer = b.contentor.copy(alpha = 0.35f).sobre(b.fundo),
    surfaceContainerHigh = b.contentor.copy(alpha = 0.5f).sobre(b.fundo)
)

private fun escuro(b: Base): ColorScheme = darkColorScheme(
    primary = b.principalClaro,
    onPrimary = b.contentorEscuro,
    primaryContainer = b.contentorEscuro,
    onPrimaryContainer = b.contentor,
    secondary = b.acentoClaro,
    onSecondary = Color(0xFF3F2E00),
    secondaryContainer = b.acento,
    onSecondaryContainer = b.acentoContentor,
    background = b.fundoEscuro,
    surface = b.fundoEscuro,
    surfaceContainerLow = Color.White.copy(alpha = 0.05f).sobre(b.fundoEscuro),
    surfaceContainer = Color.White.copy(alpha = 0.07f).sobre(b.fundoEscuro),
    surfaceContainerHigh = Color.White.copy(alpha = 0.10f).sobre(b.fundoEscuro)
)

private fun Color.sobre(fundo: Color): Color {
    val a = alpha
    return Color(
        red = red * a + fundo.red * (1 - a),
        green = green * a + fundo.green * (1 - a),
        blue = blue * a + fundo.blue * (1 - a),
        alpha = 1f
    )
}

@Composable
fun CarteiraTema(
    paleta: Paleta = Paleta.ROSE,
    modo: ModoEcra = ModoEcra.SISTEMA,
    content: @Composable () -> Unit
) {
    val escuroAtivo = when (modo) {
        ModoEcra.SISTEMA -> isSystemInDarkTheme()
        ModoEcra.CLARO -> false
        ModoEcra.ESCURO -> true
    }
    val b = base(paleta)
    MaterialTheme(
        colorScheme = if (escuroAtivo) escuro(b) else claro(b),
        content = content
    )
}
