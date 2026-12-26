using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rff.Data.Migrations
{
    /// <inheritdoc />
    public partial class DraftJottings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DraftJottings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Year = table.Column<int>(type: "int", nullable: false),
                    CoachId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Player = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Club = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Positions = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Smokie = table.Column<bool>(type: "bit", nullable: false),
                    Wished = table.Column<bool>(type: "bit", nullable: false),
                    Rank = table.Column<double>(type: "float", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DraftJottings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DraftJottings_Seasons_Year",
                        column: x => x.Year,
                        principalTable: "Seasons",
                        principalColumn: "Year",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DraftJottings_Year_CoachId_Player_Club",
                table: "DraftJottings",
                columns: new[] { "Year", "CoachId", "Player", "Club" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DraftJottings");
        }
    }
}
