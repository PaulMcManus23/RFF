using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rff.Data.Migrations
{
    /// <inheritdoc />
    public partial class SlotStats : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Behinds",
                table: "LineupSlots",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Disposals",
                table: "LineupSlots",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Goals",
                table: "LineupSlots",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Hitouts",
                table: "LineupSlots",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Marks",
                table: "LineupSlots",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Tackles",
                table: "LineupSlots",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Behinds",
                table: "LineupSlots");

            migrationBuilder.DropColumn(
                name: "Disposals",
                table: "LineupSlots");

            migrationBuilder.DropColumn(
                name: "Goals",
                table: "LineupSlots");

            migrationBuilder.DropColumn(
                name: "Hitouts",
                table: "LineupSlots");

            migrationBuilder.DropColumn(
                name: "Marks",
                table: "LineupSlots");

            migrationBuilder.DropColumn(
                name: "Tackles",
                table: "LineupSlots");
        }
    }
}
