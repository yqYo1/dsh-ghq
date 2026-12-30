{
  description = "DSH plugin for ghq-managed repositories";

  inputs.nixpkgs.url = "https://channels.nixos.org/nixos-unstable/nixexprs.tar.zst";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      package = builtins.fromJSON (builtins.readFile ./package.json);
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = f: lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          dshGhq = pkgs.stdenvNoCC.mkDerivation {
            pname = "dsh-ghq";
            inherit (package) version;
            src = self;
            nativeBuildInputs = [
              pkgs.nodejs
              pkgs.typescript
            ];
            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              tsc -p tsconfig.host.json
              tsc -p tsconfig.client.json
              runHook postBuild
            '';
            installPhase = ''
              runHook preInstall
              install -d "$out"
              cp -r package.json lib cordis.patch.yml locale icon.svg README.md "$out/"
              runHook postInstall
            '';
            meta = {
              inherit (package) description;
              license = lib.licenses.mit;
            };
          };
        in
        {
          default = dshGhq;
          dsh-ghq = dshGhq;
        }
      );

      checks = forAllSystems (pkgs: {
        dsh-ghq = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
        tests = pkgs.runCommand "dsh-ghq-tests" {
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.typescript
          ];
        } ''
          mkdir -p work
          cp -r ${self}/src ${self}/tests work/
          cp ${self}/package.json ${self}/tsconfig.base.json ${self}/tsconfig.json \
            ${self}/tsconfig.host.json ${self}/tsconfig.client.json work/
          cd work
          tsc -p tsconfig.host.json
          tsc -p tsconfig.client.json
          tsc -p tsconfig.json
          node --test tests/ghq.test.ts tests/client.test.ts
          touch "$out"
        '';
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.nodejs
            pkgs.typescript
          ];
        };
      });
    };
}
