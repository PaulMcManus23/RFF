using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rff.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlannedPositions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PlannedPositions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Year = table.Column<int>(type: "int", nullable: false),
                    CoachId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Player = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Club = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Position = table.Column<string>(type: "nvarchar(2)", maxLength: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlannedPositions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PlannedPositions_Seasons_Year",
                        column: x => x.Year,
                        principalTable: "Seasons",
                        principalColumn: "Year",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlannedPositions_Year_CoachId_Player_Club",
                table: "PlannedPositions",
                columns: new[] { "Year", "CoachId", "Player", "Club" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlannedPositions");
        }
    }
}
