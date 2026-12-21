# Guia de Instalação — BongoCat Studio

## 1. Instalação para Usuários (Windows)

### Opção A — Instalador (`BongoCatStudio-Setup.exe`)
1. Execute `release/BongoCatStudio-Setup.exe`.
2. Escolha a pasta de instalação desejada.
3. Marque a criação de atalho na Área de Trabalho e Menu Iniciar.
4. Ao abrir o aplicativo, o personagem original **Astra Cat (Demo)** já estará pronto para uso.

### Opção B — Versão Portátil (`BongoCatStudio-Portable.exe`)
1. Execute `release/BongoCatStudio-Portable.exe` diretamente sem instalação.
2. Configurações e personagens ficam salvos em `%APPDATA%\bongocat-studio\`.

### Opção C — Executável Desempacotado (`BongoCatStudio.exe`)
- Disponível em `release/win-unpacked/BongoCatStudio.exe` junto com os arquivos de runtime necessários.

## 2. Instalação em Ambiente de Desenvolvimento

### Pré-requisitos
- Windows 10 ou Windows 11 (x64)
- Node.js 20 LTS ou superior
- npm 10+

### Passos
```bash
git clone <repositorio>
cd BongoCat
npm install
npm run typecheck
npm test
npm start
```

## 3. Permissões no Windows

- Não exige privilégios de administrador para uso normal.
- Por isolamento de segurança do Windows (**UIPI**), janelas abertas *Como Administrador* não entregam eventos de hook global para aplicativos não elevados.
