package pt.carteira.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [Cliente::class, Imovel::class, Interacao::class],
    version = 1,
    exportSchema = false
)
abstract class BaseDados : RoomDatabase() {
    abstract fun clientes(): ClienteDao
    abstract fun imoveis(): ImovelDao
    abstract fun interacoes(): InteracaoDao

    companion object {
        fun criar(context: Context): BaseDados =
            Room.databaseBuilder(context, BaseDados::class.java, "carteira.db").build()
    }
}
