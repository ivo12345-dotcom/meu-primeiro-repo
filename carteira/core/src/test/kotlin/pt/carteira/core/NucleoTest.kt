package pt.carteira.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class TextoTest {
    @Test fun normaliza() {
        assertEquals("joao conceicao", Texto.normalizar("  João   CONCEIÇÃO "))
    }

    @Test fun pesquisaPorVariosCampos() {
        assertTrue(Texto.corresponde("ana lisboa", "Ana Sá", "Lisboa"))
        assertTrue(Texto.corresponde("conceicao", "Maria da Conceição"))
        assertFalse(Texto.corresponde("ana porto", "Ana Sá", "Lisboa"))
        assertTrue(Texto.corresponde("", "qualquer"))
    }

    @Test fun pesquisaTelefoneComEspacos() {
        assertTrue(Texto.corresponde("912345", "Rui", "912 345 678"))
    }

    @Test fun letrasEIniciais() {
        assertEquals('E', Texto.letraIndice("Élio"))
        assertEquals('#', Texto.letraIndice("123 Imobiliária"))
        assertEquals('#', Texto.letraIndice(""))
        assertEquals("MS", Texto.iniciais("Maria da Conceição Silva"))
        assertEquals("R", Texto.iniciais("rui"))
    }

    @Test fun ordemAlfabeticaPortuguesa() {
        val nomes = listOf("zé", "Álvaro", "123", "andré", "Bruno")
        assertEquals(listOf("Álvaro", "andré", "Bruno", "zé", "123"), nomes.sortedWith(Texto.ordemAlfabetica))
    }
}

class TelefoneTest {
    @Test fun internacional() {
        assertEquals("351912345678", Telefone.internacional("912 345 678"))
        assertEquals("351912345678", Telefone.internacional("+351 912 345 678"))
        assertEquals("447700900123", Telefone.internacional("0044 7700 900123"))
        assertNull(Telefone.internacional("12"))
    }

    @Test fun formatar() {
        assertEquals("912 345 678", Telefone.formatar("912345678"))
        assertEquals("+351 912 345 678", Telefone.formatar("+351912345678"))
        assertEquals("+44 7700 900123", Telefone.formatar("+44 7700 900123"))
    }

    @Test fun mesmoNumero() {
        assertTrue(Telefone.mesmoNumero("912345678", "+351 912 345 678"))
        assertFalse(Telefone.mesmoNumero("912345678", "912345679"))
    }
}

class ValidacaoTest {
    @Test fun nif() {
        assertTrue(Validacao.nifValido("123456789"))
        assertTrue(Validacao.nifValido("PT 123 456 789"))
        assertFalse(Validacao.nifValido("123456780"))
        assertFalse(Validacao.nifValido("12345"))
        assertFalse(Validacao.nifValido("412345678")) // prefixo 4x invalido
    }

    @Test fun email() {
        assertTrue(Validacao.emailValido("ana@exemplo.pt"))
        assertFalse(Validacao.emailValido("ana@exemplo"))
        assertFalse(Validacao.emailValido("ana exemplo.pt"))
    }
}

class MoedaTest {
    @Test fun ler() {
        assertEquals(250_000L, Moeda.ler("250.000"))
        assertEquals(250_000L, Moeda.ler("250 000 €"))
        assertEquals(300_000L, Moeda.ler("300k"))
        assertEquals(1_500_000L, Moeda.ler("1,5M"))
        assertEquals(1_234L, Moeda.ler("1.234,56"))
        assertNull(Moeda.ler(""))
        assertNull(Moeda.ler("abc"))
    }

    @Test fun formatar() {
        assertEquals("250 000 €", Moeda.formatar(250_000))
        assertEquals("950 €", Moeda.formatar(950))
        assertEquals("1 500 000 €", Moeda.formatar(1_500_000))
        assertEquals("250 mil €", Moeda.compacto(250_000))
        assertEquals("1,5 M€", Moeda.compacto(1_500_000))
        assertEquals("2 M€", Moeda.compacto(2_000_000))
    }

    @Test fun intervalo() {
        assertNull(Moeda.intervalo(null, null))
        assertEquals("até 300 mil €", Moeda.intervalo(null, 300_000))
        assertEquals("200 mil € – 300 mil €", Moeda.intervalo(200_000, 300_000))
    }
}

class CsvTest {
    @Test fun escapa() {
        assertEquals("a;\"b;c\";\"diz \"\"ola\"\"\";", Csv.linha(listOf("a", "b;c", "diz \"ola\"", null)))
    }

    @Test fun documentoComBom() {
        val doc = Csv.documento(listOf("Nome"), listOf(listOf("Ana")))
        assertTrue(doc.startsWith("﻿Nome\r\nAna\r\n"))
    }
}

class AgendaTest {
    @Test fun situacoes() {
        assertEquals(Agenda.Situacao.EM_ATRASO, Agenda.situacao(9, 10))
        assertEquals(Agenda.Situacao.HOJE, Agenda.situacao(10, 10))
        assertEquals(Agenda.Situacao.ESTA_SEMANA, Agenda.situacao(17, 10))
        assertEquals(Agenda.Situacao.MAIS_TARDE, Agenda.situacao(18, 10))
        assertEquals(Agenda.Situacao.SEM_DATA, Agenda.situacao(null, 10))
        assertEquals("Amanhã", Agenda.relativo(11, 10))
        assertEquals("Há 3 dias", Agenda.relativo(7, 10))
    }
}

class CorrespondenciaTest {
    private val procura = Correspondencia.Procura(
        negocio = "VENDA", tipoImovel = "APARTAMENTO", tipologia = "T2",
        orcamentoMin = 200_000, orcamentoMax = 300_000, zonas = "Lisboa, Oeiras"
    )
    private val oferta = Correspondencia.Oferta(
        negocio = "VENDA", tipoImovel = "APARTAMENTO", tipologia = "T2",
        preco = 280_000, localidade = "Oeiras", zona = "Paço de Arcos"
    )

    @Test fun encaixePerfeito() {
        val r = Correspondencia.avaliar(procura, oferta)
        assertEquals(100, r.pontos)
        assertTrue(r.compativel)
    }

    @Test fun negocioOuTipoDiferenteExclui() {
        assertFalse(Correspondencia.avaliar(procura, oferta.copy(negocio = "ARRENDAMENTO")).compativel)
        assertEquals(0, Correspondencia.avaliar(procura, oferta.copy(tipoImovel = "MORADIA")).pontos)
    }

    @Test fun precoLigeiramenteAcimaAvisa() {
        val r = Correspondencia.avaliar(procura, oferta.copy(preco = 320_000))
        assertTrue(r.compativel)
        assertTrue(r.alertas.any { it.contains("10%") })
        assertFalse(Correspondencia.avaliar(procura, oferta.copy(preco = 400_000)).compativel)
    }

    @Test fun zonaSemAcentos() {
        val r = Correspondencia.avaliar(procura.copy(zonas = "paco de arcos"), oferta)
        assertTrue(r.motivos.contains("Na zona pretendida"))
    }

    @Test fun tipologia() {
        assertEquals(5, Correspondencia.quartos("T5+"))
        assertEquals(4, Correspondencia.quartos("v4"))
        assertNull(Correspondencia.quartos("loja"))
        val maior = Correspondencia.avaliar(procura.copy(tipologia = "T2+"), oferta.copy(tipologia = "T3"))
        assertEquals(100, maior.pontos)
        val menor = Correspondencia.avaliar(procura, oferta.copy(tipologia = "T1"))
        assertTrue(menor.alertas.isNotEmpty())
    }
}
