pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.PREFER_SETTINGS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "carteira"
include(":core")

// O modulo :app precisa do SDK do Android. Sem ele da para correr na mesma os
// testes do nucleo com:  gradle -PcoreOnly=true :core:test
val coreOnly = providers.gradleProperty("coreOnly").orNull == "true"
if (!coreOnly) include(":app")
