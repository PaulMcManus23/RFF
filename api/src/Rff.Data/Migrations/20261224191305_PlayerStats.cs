using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rff.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlayerStats : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "StatRounds",
                columns: table => new
                {
                    Year = table.Column<int>(type: "int", nullable: false),
                    Round = table.Column<int>(type: "int", nullable: false),
                    Matches = table.Column<int>(type: "int", nullable: false),
                    FetchedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StatRounds", x => new { x.Year, x.Round });
                });

            migrationBuilder.CreateTable(
                name: "PlayerGames",
                columns: table => new
                {
                    Year = table.Column<int>(type: "int", nullable: false),
                    Round = table.Column<int>(type: "int", nullable: false),
                    AflId = table.Column<int>(type: "int", nullable: false),
                    MatchId = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Player = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Club = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Goals = table.Column<int>(type: "int", nullable: false),
                    Behinds = table.Column<int>(type: "int", nullable: false),
                    Disposals = table.Column<int>(type: "int", nullable: false),
                    Tackles = table.Column<int>(type: "int", nullable: false),
                    Hitouts = table.Column<int>(type: "int", nullable: false),
                    Marks = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlayerGames", x => new { x.Year, x.Round, x.AflId, x.MatchId });
                    table.ForeignKey(
                        name: "FK_PlayerGames_StatRounds_Year_Round",
                        columns: x => new { x.Year, x.Round },
                        principalTable: "StatRounds",
                        principalColumns: new[] { "Year", "Round" },
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlayerGames");

            migrationBuilder.DropTable(
                name: "StatRounds");
        }
    }
}
