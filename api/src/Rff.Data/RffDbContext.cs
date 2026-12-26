using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;
using Rff.Domain.Draft;

namespace Rff.Data;

public sealed class RffDbContext(DbContextOptions<RffDbContext> options) : DbContext(options)
{
    public DbSet<PersonRow> People => Set<PersonRow>();

    public DbSet<VisitorRow> Visitors => Set<VisitorRow>();

    public DbSet<PlannedPositionRow> PlannedPositions => Set<PlannedPositionRow>();

    public DbSet<JottingRow> Jottings => Set<JottingRow>();

    public DbSet<SeasonRow> Seasons => Set<SeasonRow>();

    public DbSet<CoachRow> Coaches => Set<CoachRow>();

    public DbSet<PlayerRow> Players => Set<PlayerRow>();

    public DbSet<StatRoundRow> StatRounds => Set<StatRoundRow>();

    public DbSet<PlayerGameRow> PlayerGames => Set<PlayerGameRow>();

    public DbSet<ListEntryRow> ListEntries => Set<ListEntryRow>();

    public DbSet<RoundRow> Rounds => Set<RoundRow>();

    public DbSet<MatchRow> Matches => Set<MatchRow>();

    public DbSet<SlotRow> LineupSlots => Set<SlotRow>();

    public DbSet<AuditRow> Audit => Set<AuditRow>();

    public DbSet<HonourRow> HonourRoll => Set<HonourRow>();

    public DbSet<RecordRow> Records => Set<RecordRow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.Entity<PersonRow>(e =>
        {
            e.ToTable("People").HasKey(p => p.Id);
            e.Property(p => p.Id).HasMaxLength(64);
            e.Property(p => p.Name).HasMaxLength(100);
            e.Property(p => p.Email).HasMaxLength(256);
            e.HasIndex(p => p.Email).IsUnique().HasFilter("[Email] IS NOT NULL");
        });

        modelBuilder.Entity<VisitorRow>(e =>
        {
            e.ToTable("Visitors").HasKey(v => v.Email);
            e.Property(v => v.Email).HasMaxLength(256);
        });

        modelBuilder.Entity<SeasonRow>(e =>
        {
            e.ToTable("Seasons").HasKey(s => s.Year);
            e.Property(s => s.Year).ValueGeneratedNever();
            e.Property(s => s.Status).HasMaxLength(20);
            e.Property(s => s.RowVersion).IsRowVersion();
        });

        // Tied to the season, not the coach's row: saving a season rewrites its coaches.
        modelBuilder.Entity<JottingRow>(e =>
        {
            e.ToTable("DraftJottings").HasKey(j => j.Id);
            e.HasIndex(j => new { j.Year, j.CoachId, j.Player, j.Club }).IsUnique();
            e.Property(j => j.CoachId).HasMaxLength(64);
            e.Property(j => j.Player).HasMaxLength(JottingRules.PlayerLength);
            e.Property(j => j.Club).HasMaxLength(JottingRules.ClubLength);
            e.Property(j => j.Note).HasMaxLength(JottingRules.NoteLength);
            e.Property(j => j.Positions).HasMaxLength(40);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(j => j.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlannedPositionRow>(e =>
        {
            e.ToTable("PlannedPositions").HasKey(n => n.Id);
            e.HasIndex(n => new { n.Year, n.CoachId, n.Player, n.Club }).IsUnique();
            e.Property(n => n.CoachId).HasMaxLength(64);
            e.Property(n => n.Player).HasMaxLength(100);
            e.Property(n => n.Club).HasMaxLength(8);
            e.Property(n => n.Position).HasMaxLength(2);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(n => n.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CoachRow>(e =>
        {
            e.ToTable("SeasonCoaches").HasKey(c => new { c.Year, c.Id });
            e.Property(c => c.Id).HasMaxLength(64);
            e.Property(c => c.PersonId).HasMaxLength(64);
            e.Property(c => c.Name).HasMaxLength(100);
            e.Property(c => c.Owed).HasPrecision(9, 2);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(c => c.Year).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<PersonRow>().WithMany().HasForeignKey(c => c.PersonId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PlayerRow>(e =>
        {
            e.ToTable("Players").HasKey(p => new { p.Year, p.Ordinal });
            e.Property(p => p.Name).HasMaxLength(100);
            e.Property(p => p.Club).HasMaxLength(8);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(p => p.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<StatRoundRow>(e => e.ToTable("StatRounds").HasKey(r => new { r.Year, r.Round }));

        modelBuilder.Entity<PlayerGameRow>(e =>
        {
            e.ToTable("PlayerGames").HasKey(g => new { g.Year, g.Round, g.AflId, g.MatchId });
            e.Property(g => g.MatchId).HasMaxLength(32);
            e.Property(g => g.Player).HasMaxLength(100);
            e.Property(g => g.Club).HasMaxLength(8);
            e.HasOne<StatRoundRow>().WithMany().HasForeignKey(g => new { g.Year, g.Round }).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListEntryRow>(e =>
        {
            e.ToTable("ListEntries").HasKey(l => new { l.Year, l.CoachId, l.Ordinal });
            e.Property(l => l.CoachId).HasMaxLength(64);
            e.Property(l => l.Pick).HasMaxLength(8);
            e.Property(l => l.Player).HasMaxLength(100);
            e.Property(l => l.Club).HasMaxLength(8);
            e.Property(l => l.Replaces).HasMaxLength(100);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(l => l.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RoundRow>(e =>
        {
            e.ToTable("Rounds").HasKey(r => new { r.Year, r.Number });
            e.Property(r => r.Stage).HasMaxLength(20);
            e.Property(r => r.Name).HasMaxLength(100);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(r => r.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MatchRow>(e =>
        {
            e.ToTable("Matches").HasKey(m => new { m.Year, m.Round, m.Ordinal });
            e.Property(m => m.Home).HasMaxLength(64);
            e.Property(m => m.Away).HasMaxLength(64);
            e.HasOne<RoundRow>().WithMany().HasForeignKey(m => new { m.Year, m.Round }).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SlotRow>(e =>
        {
            e.ToTable("LineupSlots").HasKey(s => new { s.Year, s.Round, s.Match, s.Side, s.Ordinal });
            e.Property(s => s.Side).HasMaxLength(4);
            e.Property(s => s.CoachId).HasMaxLength(64);
            e.Property(s => s.Pos).HasMaxLength(2);
            e.Property(s => s.Player).HasMaxLength(100);
            e.Property(s => s.Club).HasMaxLength(8);
            e.Property(s => s.Note).HasMaxLength(200);
            e.HasOne<MatchRow>().WithMany().HasForeignKey(s => new { s.Year, s.Round, s.Match }).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(s => new { s.CoachId, s.Year });
        });

        modelBuilder.Entity<AuditRow>(e =>
        {
            e.ToTable("AuditEntries").HasKey(a => new { a.Year, a.Seq });
            e.Property(a => a.By).HasMaxLength(100);
            e.Property(a => a.Action).HasMaxLength(20);
            e.Property(a => a.Detail).HasMaxLength(500);
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(a => a.Year).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<HonourRow>(e =>
        {
            e.ToTable("HonourRoll").HasKey(h => new { h.SeasonYear, h.Ordinal });
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(h => h.SeasonYear).OnDelete(DeleteBehavior.Cascade);
            e.Property(h => h.Winner).HasMaxLength(100);
            e.Property(h => h.RunnerUp).HasMaxLength(100);
        });

        modelBuilder.Entity<RecordRow>(e =>
        {
            e.ToTable("RecordScores").HasKey(r => new { r.SeasonYear, r.Ordinal });
            e.HasOne<SeasonRow>().WithMany().HasForeignKey(r => r.SeasonYear).OnDelete(DeleteBehavior.Cascade);
            e.Property(r => r.Round).HasMaxLength(20);
            e.Property(r => r.Coach).HasMaxLength(100);
        });
    }
}
