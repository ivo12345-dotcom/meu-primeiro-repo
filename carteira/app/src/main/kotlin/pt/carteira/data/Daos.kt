package pt.carteira.data

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface ClienteDao {
    @Query("SELECT * FROM clientes")
    fun observarTodos(): Flow<List<Cliente>>

    @Query("SELECT * FROM clientes WHERE id = :id")
    fun observar(id: Long): Flow<Cliente?>

    @Query("SELECT * FROM clientes WHERE id = :id")
    suspend fun obter(id: Long): Cliente?

    @Query("SELECT * FROM clientes")
    suspend fun todos(): List<Cliente>

    @Query(
        "SELECT * FROM clientes WHERE proximoContacto IS NOT NULL AND proximoContacto <= :dia " +
            "AND estado NOT IN ('FECHADO', 'PERDIDO') ORDER BY proximoContacto"
    )
    suspend fun pendentesAte(dia: Long): List<Cliente>

    @Insert
    suspend fun inserir(cliente: Cliente): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun inserirTodos(clientes: List<Cliente>)

    @Update
    suspend fun atualizar(cliente: Cliente)

    @Delete
    suspend fun apagar(cliente: Cliente)

    @Query("DELETE FROM clientes")
    suspend fun apagarTodos()
}

@Dao
interface ImovelDao {
    @Query("SELECT * FROM imoveis ORDER BY atualizadoEm DESC")
    fun observarTodos(): Flow<List<Imovel>>

    @Query("SELECT * FROM imoveis WHERE id = :id")
    fun observar(id: Long): Flow<Imovel?>

    @Query("SELECT * FROM imoveis WHERE id = :id")
    suspend fun obter(id: Long): Imovel?

    @Query("SELECT * FROM imoveis")
    suspend fun todos(): List<Imovel>

    @Insert
    suspend fun inserir(imovel: Imovel): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun inserirTodos(imoveis: List<Imovel>)

    @Update
    suspend fun atualizar(imovel: Imovel)

    @Delete
    suspend fun apagar(imovel: Imovel)

    @Query("DELETE FROM imoveis")
    suspend fun apagarTodos()
}

@Dao
interface InteracaoDao {
    @Query("SELECT * FROM interacoes WHERE clienteId = :clienteId ORDER BY data DESC")
    fun observarDoCliente(clienteId: Long): Flow<List<Interacao>>

    @Query("SELECT * FROM interacoes ORDER BY data DESC LIMIT :limite")
    fun observarRecentes(limite: Int): Flow<List<Interacao>>

    @Query("SELECT * FROM interacoes")
    suspend fun todas(): List<Interacao>

    @Insert
    suspend fun inserir(interacao: Interacao): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun inserirTodas(interacoes: List<Interacao>)

    @Delete
    suspend fun apagar(interacao: Interacao)

    @Query("DELETE FROM interacoes")
    suspend fun apagarTodas()
}
