{
  description = "Server-rendered dashboard for the living room TV, served from the homelab";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-darwin"
      ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      # The built server: `tv-dashboard` listens on $PORT (8090) and $HOST (0.0.0.0).
      packages = forAll (pkgs: {
        default = pkgs.buildNpmPackage {
          pname = "tv-dashboard";
          version = "0.1.0";
          src = self;
          npmDepsHash = "sha256-3m9whcMcIpcbcFSjtXIqetY0X1dbZGonIJ9Liykq8Pk=";
          meta.mainProgram = "tv-dashboard";
        };
      });

      # `nix develop`, then `npm run dev` for a live-reloading server on :8090.
      devShells = forAll (pkgs: {
        default = pkgs.mkShell { packages = [ pkgs.nodejs ]; };
      });
    };
}
