@echo off
rem O atalho "Arlequin" do ambiente de trabalho aponta para aqui: abre o ecra do barco e, se o programa
rem do barco estiver parado, arranca-o primeiro. Ver abrir.js.
title Arlequin
node "%~dp0abrir.js"
if errorlevel 1 pause
