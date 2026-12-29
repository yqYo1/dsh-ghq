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
            dontConfigure = true;
            dontBuild = true;
            installPhase = ''
              runHook preInstall
              install -d "$out"
              cp -r package.json index.js client.js cordis.patch.yml locale icon.svg README.md "$out/"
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
          nativeBuildInputs = [ pkgs.nodejs ];
        } ''
          mkdir -p work/tests
          cp ${self}/index.js ${self}/package.json work/
          cp ${self}/tests/ghq.test.mjs work/tests/
          cd work
          node --test
          touch "$out"
        '';
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs ];
        };
      });
    };
}
