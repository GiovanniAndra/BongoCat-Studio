# Guia de Build

No Windows:

```powershell
npm install
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run package:win
```

O resultado fica em `release/`. Dependências nativas são empacotadas sem reconstrução automática (`npmRebuild: false`). Para alterar a cadeia de assinatura, configure um certificado válido no ambiente antes do build.
