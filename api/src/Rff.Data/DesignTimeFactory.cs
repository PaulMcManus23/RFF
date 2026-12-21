using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Rff.Data;

/// <summary>Lets <c>dotnet ef</c> build the model for migrations. It never connects.</summary>
internal sealed class DesignTimeFactory : IDesignTimeDbContextFactory<RffDbContext>
{
    public RffDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<RffDbContext>();
        DataServices.Configure(options, "Server=.;Database=Rff;Integrated Security=true");
        return new RffDbContext(options.Options);
    }
}
