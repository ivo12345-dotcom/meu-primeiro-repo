package pt.carteira.ui

import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.HomeWork
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.People
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument

object Rotas {
    const val PAINEL = "painel"
    const val CLIENTES = "clientes"
    const val IMOVEIS = "imoveis"
    const val MAIS = "mais"
    const val CLIENTE = "cliente/{id}"
    const val CLIENTE_EDITAR = "cliente/editar/{id}"
    const val IMOVEL = "imovel/{id}"
    const val IMOVEL_EDITAR = "imovel/editar/{id}?proprietario={proprietario}"

    fun cliente(id: Long) = "cliente/$id"
    fun editarCliente(id: Long = 0) = "cliente/editar/$id"
    fun imovel(id: Long) = "imovel/$id"
    fun editarImovel(id: Long = 0, proprietario: Long = 0) = "imovel/editar/$id?proprietario=$proprietario"
}

private enum class Aba(val rota: String, val titulo: String, val icone: ImageVector) {
    PAINEL(Rotas.PAINEL, "Painel", Icons.Filled.Dashboard),
    CLIENTES(Rotas.CLIENTES, "Clientes", Icons.Filled.People),
    IMOVEIS(Rotas.IMOVEIS, "Imóveis", Icons.Filled.HomeWork),
    MAIS(Rotas.MAIS, "Mais", Icons.Filled.MoreHoriz)
}

/** Ir para uma aba sem empilhar ecrãs repetidos. */
fun NavHostController.irParaAba(rota: String) {
    navigate(rota) {
        popUpTo(graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Navegacao(vm: MainViewModel) {
    val nav = rememberNavController()
    val entrada by nav.currentBackStackEntryAsState()
    val rotaAtual = entrada?.destination?.route
    val mostrarBarra = Aba.entries.any { it.rota == rotaAtual }
    val snackbar = remember { SnackbarHostState() }
    val mensagem by vm.mensagem.collectAsState()

    LaunchedEffect(mensagem) {
        mensagem?.let {
            snackbar.showSnackbar(it)
            vm.mensagemMostrada()
        }
    }

    Scaffold(
        contentWindowInsets = WindowInsets.navigationBars,
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            if (mostrarBarra) {
                NavigationBar {
                    Aba.entries.forEach { aba ->
                        NavigationBarItem(
                            selected = rotaAtual == aba.rota,
                            onClick = { nav.irParaAba(aba.rota) },
                            icon = { Icon(aba.icone, contentDescription = null) },
                            label = { Text(aba.titulo) }
                        )
                    }
                }
            }
        }
    ) { padding ->
        Box(Modifier.padding(padding).consumeWindowInsets(padding)) {
            NavHost(
                navController = nav,
                startDestination = Rotas.PAINEL,
                enterTransition = { fadeIn() },
                exitTransition = { fadeOut() }
            ) {
                composable(Rotas.PAINEL) { PainelEcra(vm, nav) }
                composable(Rotas.CLIENTES) { ClientesEcra(vm, nav) }
                composable(Rotas.IMOVEIS) { ImoveisEcra(vm, nav) }
                composable(Rotas.MAIS) { MaisEcra(vm) }

                composable(
                    Rotas.CLIENTE,
                    arguments = listOf(navArgument("id") { type = NavType.LongType }),
                    enterTransition = { slideInHorizontally { it / 3 } + fadeIn() },
                    popExitTransition = { slideOutHorizontally { it / 3 } + fadeOut() }
                ) { e ->
                    ClienteDetalheEcra(vm, nav, e.arguments?.getLong("id") ?: 0L)
                }
                composable(
                    Rotas.CLIENTE_EDITAR,
                    arguments = listOf(navArgument("id") { type = NavType.LongType }),
                    enterTransition = { slideInHorizontally { it / 3 } + fadeIn() },
                    popExitTransition = { slideOutHorizontally { it / 3 } + fadeOut() }
                ) { e ->
                    ClienteFormEcra(vm, nav, e.arguments?.getLong("id") ?: 0L)
                }
                composable(
                    Rotas.IMOVEL,
                    arguments = listOf(navArgument("id") { type = NavType.LongType }),
                    enterTransition = { slideInHorizontally { it / 3 } + fadeIn() },
                    popExitTransition = { slideOutHorizontally { it / 3 } + fadeOut() }
                ) { e ->
                    ImovelDetalheEcra(vm, nav, e.arguments?.getLong("id") ?: 0L)
                }
                composable(
                    Rotas.IMOVEL_EDITAR,
                    arguments = listOf(
                        navArgument("id") { type = NavType.LongType },
                        navArgument("proprietario") { type = NavType.LongType; defaultValue = 0L }
                    ),
                    enterTransition = { slideInHorizontally { it / 3 } + fadeIn() },
                    popExitTransition = { slideOutHorizontally { it / 3 } + fadeOut() }
                ) { e ->
                    ImovelFormEcra(vm, nav, e.arguments?.getLong("id") ?: 0L, e.arguments?.getLong("proprietario") ?: 0L)
                }
            }
        }
    }
}
