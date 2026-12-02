package pt.carteira.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Azul petróleo + dourado: sóbrio, "imobiliária".
private val Claro = lightColorScheme(
    primary = Color(0xFF1B4F5C),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFC4E8F2),
    onPrimaryContainer = Color(0xFF001F26),
    secondary = Color(0xFF8C6D1F),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE08C),
    onSecondaryContainer = Color(0xFF2B2000),
    tertiary = Color(0xFF4C6358),
    background = Color(0xFFF6F8F9),
    surface = Color(0xFFF6F8F9),
    surfaceVariant = Color(0xFFDCE4E7),
    surfaceContainerLow = Color(0xFFFFFFFF),
    surfaceContainer = Color(0xFFEEF2F4),
    surfaceContainerHigh = Color(0xFFE6ECEE)
)

private val Escuro = darkColorScheme(
    primary = Color(0xFF8DD0E2),
    onPrimary = Color(0xFF003641),
    primaryContainer = Color(0xFF004E5D),
    onPrimaryContainer = Color(0xFFC4E8F2),
    secondary = Color(0xFFE9C25A),
    onSecondary = Color(0xFF3F2E00),
    secondaryContainer = Color(0xFF5B4300),
    onSecondaryContainer = Color(0xFFFFE08C),
    tertiary = Color(0xFFB3CCBE),
    background = Color(0xFF101415),
    surface = Color(0xFF101415),
    surfaceVariant = Color(0xFF3F484B),
    surfaceContainerLow = Color(0xFF181D1F),
    surfaceContainer = Color(0xFF1D2224),
    surfaceContainerHigh = Color(0xFF272C2E)
)

@Composable
fun CarteiraTema(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (isSystemInDarkTheme()) Escuro else Claro,
        content = content
    )
}
