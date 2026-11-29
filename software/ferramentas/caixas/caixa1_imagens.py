# Tira as imagens da caixa 1 a partir das peças soltas que o caixa1_base.py escreve.
#
#   python caixa1_imagens.py <pasta das peças soltas> <pasta de saída>
#
# Precisa do vtk. As placas e as fichas aparecem só para se ver o conjunto; não se imprimem. Os fios
# não se desenham: são fios de encaixe, passam por cima e cada um fica onde calhar.
# Ao lado de cada imagem fica um .json com o sítio, em pixels, de alguns pontos da peça (o sensor, a
# plaquinha, o ESP32, o cabo), para quem quiser pôr legendas por cima (caixa1_folha.py).
import json
import math
import os
import sys

import vtk

sys.stdout.reconfigure(encoding='utf-8')

CORES = {
    'base': (0.80, 0.82, 0.85), 'ensaio': (0.80, 0.82, 0.85),
    'esp_pcb': (0.10, 0.13, 0.15), 'esp_baixo': (0.62, 0.64, 0.66), 'esp_reguas': (0.18, 0.18, 0.20),
    'esp_usb': (0.45, 0.47, 0.50),
    'sen_pcb': (0.12, 0.25, 0.55), 'sen_cima': (0.20, 0.20, 0.22),
    'plq_pcb': (0.10, 0.45, 0.25), 'plq_cima': (0.16, 0.16, 0.18),
}


def ator(pasta, nome, desloca=(0, 0, 0), opacidade=1.0):
    leitor = vtk.vtkSTLReader()
    leitor.SetFileName(os.path.join(pasta, nome + '.stl'))
    normais = vtk.vtkPolyDataNormals()
    normais.SetInputConnection(leitor.GetOutputPort())
    normais.SetFeatureAngle(35)
    normais.SplittingOn()
    m = vtk.vtkPolyDataMapper()
    m.SetInputConnection(normais.GetOutputPort())
    a = vtk.vtkActor()
    a.SetMapper(m)
    p = a.GetProperty()
    p.SetColor(*CORES[nome])
    p.SetOpacity(opacidade)
    p.SetAmbient(0.25)
    p.SetDiffuse(0.75)
    p.SetSpecular(0.10)
    p.SetSpecularPower(20)
    a.SetPosition(*desloca)
    return a


def pinta(fonte, cor):
    m = vtk.vtkPolyDataMapper()
    m.SetInputConnection(fonte.GetOutputPort())
    a = vtk.vtkActor()
    a.SetMapper(m)
    a.GetProperty().SetColor(*cor)
    a.GetProperty().SetAmbient(0.25)
    a.GetProperty().SetDiffuse(0.75)
    return a


def tubo(caminho, raio, cor):
    """Um cabo: uma curva suave pelos pontos dados (com pontos a meio, para não fugir do caminho)."""
    pontos = vtk.vtkPoints()
    for a, b in zip(caminho, caminho[1:]):
        n = max(1, int(math.dist(a, b) / 4.0))
        for k in range(n):
            pontos.InsertNextPoint(*[a[i] + (b[i] - a[i]) * k / n for i in range(3)])
    pontos.InsertNextPoint(*caminho[-1])
    curva = vtk.vtkParametricSpline()
    curva.SetPoints(pontos)
    fonte = vtk.vtkParametricFunctionSource()
    fonte.SetParametricFunction(curva)
    fonte.SetUResolution(400)
    t = vtk.vtkTubeFilter()
    t.SetInputConnection(fonte.GetOutputPort())
    t.SetRadius(raio)
    t.SetNumberOfSides(16)
    t.CappingOn()
    return pinta(t, cor)


def imagem(ficheiro, atores, olho, alvo, largura=1600, altura=1000, angulo=24.0, cima=(0, 0, 1), marcas=None):
    ren = vtk.vtkRenderer()
    ren.SetBackground(1, 1, 1)
    for a in atores:
        ren.AddActor(a)
    luzes = vtk.vtkLightKit()
    luzes.SetKeyLightIntensity(0.95)
    luzes.SetKeyToFillRatio(2.2)
    luzes.SetKeyToHeadRatio(4.0)
    luzes.AddLightsToRenderer(ren)
    janela = vtk.vtkRenderWindow()
    janela.SetOffScreenRendering(1)
    janela.SetMultiSamples(8)
    janela.SetSize(largura, altura)
    janela.AddRenderer(ren)
    # sombra suave nos cantos, para se perceber o relevo
    passos = vtk.vtkRenderStepsPass()
    sombra = vtk.vtkSSAOPass()
    sombra.SetRadius(6.0)
    sombra.SetBias(0.2)
    sombra.SetKernelSize(96)
    sombra.BlurOn()
    sombra.SetDelegatePass(passos)
    ren.SetPass(sombra)
    cam = ren.GetActiveCamera()
    cam.SetPosition(*olho)
    cam.SetFocalPoint(*alvo)
    cam.SetViewUp(*cima)
    cam.SetViewAngle(angulo)
    ren.ResetCameraClippingRange()
    janela.Render()
    filtro = vtk.vtkWindowToImageFilter()
    filtro.SetInput(janela)
    filtro.Update()
    escritor = vtk.vtkPNGWriter()
    escritor.SetFileName(ficheiro)
    escritor.SetInputConnection(filtro.GetOutputPort())
    escritor.Write()
    if marcas:
        sitios = {}
        for nome, ponto in marcas.items():
            c = vtk.vtkCoordinate()
            c.SetCoordinateSystemToWorld()
            c.SetValue(*ponto)
            x, y = c.GetComputedDoubleDisplayValue(ren)
            sitios[nome] = [round(x, 1), round(altura - y, 1)]
        with open(os.path.splitext(ficheiro)[0] + '.json', 'w', encoding='utf-8') as f:
            json.dump(sitios, f)
    print('escrita', ficheiro)


def main():
    pecas, saida = sys.argv[1], sys.argv[2]
    os.makedirs(saida, exist_ok=True)
    with open(os.path.join(pecas, 'cabo.json'), encoding='utf-8') as f:
        m = json.load(f)
    e0, e1 = m['esp']
    p0, p1 = m['plaquinha']
    xs, comp = m['sensor'], m['comprimento']
    placas = ['esp_pcb', 'esp_baixo', 'esp_reguas', 'esp_usb', 'sen_pcb', 'sen_cima', 'plq_pcb', 'plq_cima']
    marcas = {'sensor': (xs, 0, 9), 'plaquinha': ((p0 + p1) / 2, -8, 11), 'esp': ((e0 + e1) / 2, 0, 11),
              'cabo': (e1 + 60, 0, 6), 'proa': (comp - 8, 11.6, 4), 'unhas': (p0, -13, 12), 'cola': (p1, -13, 11),
              'sensor_base': (xs, 0, 4), 'plaquinha_base': ((p0 + p1) / 2, 0, 3.5), 'esp_base': ((e0 + e1) / 2, 0, 4),
              'berco': (e1 + 47, 0, 6), 'ponta0': (0, 0, 3), 'ponta1': (comp, 0, 3)}

    def conjunto():
        return [ator(pecas, n) for n in ['base'] + placas] + [tubo(m['usb'], 2.2, (0.30, 0.31, 0.33))]

    de_cima = dict(olho=(comp / 2 + 5, -265, 300), alvo=(comp / 2 + 5, -2, 4), altura=800, marcas=marcas)
    # 1. o conjunto montado
    imagem(os.path.join(saida, 'caixa1-conjunto.png'), conjunto(), **de_cima)
    # 2. só a base, como sai da impressora
    imagem(os.path.join(saida, 'caixa1-base.png'), [ator(pecas, 'base')], **de_cima)
    # 3. o sítio da plaquinha, de perto, sem ela e com ela
    perto = dict(olho=(p0 - 42, -118, 92), alvo=((p0 + p1) / 2 - 2, 0, 6), angulo=26, marcas=marcas)
    imagem(os.path.join(saida, 'caixa1-plaquinha-sitio.png'), [ator(pecas, 'base')], **perto)
    imagem(os.path.join(saida, 'caixa1-plaquinha.png'), conjunto(), **perto)
    # 4. a ponta do ESP32, de perto, vista do lado do USB
    imagem(os.path.join(saida, 'caixa1-esp32.png'), conjunto(), olho=(e1 + 117, -112, 82), alvo=(e1 + 7, 0, 10), angulo=26)
    # 5. as torres do ESP32 sem a placa: os espigões, os quartos de anel e os batentes
    imagem(os.path.join(saida, 'caixa1-torres.png'), [ator(pecas, 'base')], olho=(e1 + 61, -88, 58), alvo=(e1 + 1, 0, 5), angulo=26)
    # 6. a ponta do sensor, de perto
    imagem(os.path.join(saida, 'caixa1-sensor.png'), conjunto(), olho=(-22, -62, 56), alvo=(30, 0, 7), angulo=26)
    # 7. como se monta: as placas levantadas por cima dos apoios
    explodido = [ator(pecas, 'base')] + [ator(pecas, n, (0, 0, 16)) for n in placas if n != 'esp_usb']
    imagem(os.path.join(saida, 'caixa1-montagem.png'), explodido, olho=(comp / 2 + 5, -280, 300), alvo=(comp / 2 + 5, -2, 12),
           altura=860, marcas=marcas)
    # 8. a peça de ensaio
    imagem(os.path.join(saida, 'caixa1-ensaio.png'), [ator(pecas, 'ensaio')], olho=(10, -95, 80), alvo=(48, 17, 3), angulo=26, altura=900)


if __name__ == '__main__':
    main()
